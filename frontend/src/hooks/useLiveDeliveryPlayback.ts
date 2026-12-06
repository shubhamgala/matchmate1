import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import {
  applyDeliveryToSnapshot,
  buildDemoReplaySequence,
  deriveCanonicalDeliveryNotation,
} from '../services/deliveryPlaybackEngine';
import {
  createSampleLiveMatchEventProvider,
  mergeIncomingLiveEvents,
  type LiveFeedInitialState,
  type LiveMatchEventProvider,
} from '../services/liveMatchEventProvider';
import type {
  DeliveryScoreboardSnapshot,
  DemoDeliveryEvent,
  DemoReplaySequence,
  LiveConnectionStatus,
  LiveMatchEvent,
  LiveProviderSnapshot,
  Match,
  MatchCentreData,
  PlaybackPhase,
  PlaybackSpeed,
  SnapshotBatterState,
  SnapshotBowlerState,
  Team,
} from '../types/cricket';

export interface UseLiveDeliveryPlaybackOptions {
  match: Match;
  centreData?: MatchCentreData;
  teamsById: Record<string, Team>;
  isActiveTab: boolean;
  provider?: LiveMatchEventProvider;
  deliveryDurationMs?: number;
}

export interface LiveDeliveryPlaybackState {
  connectionStatus: LiveConnectionStatus;
  providerLabel: string;
  isDemoProvider: boolean;
  lastUpdatedISO: string | null;
  errorMessage: string | null;
  isVisualPaused: boolean;
  isAnimating: boolean;
  isReplayingLast: boolean;
  isWaitingForDelivery: boolean;
  pendingQueueCount: number;
  isDisplayBehindFeed: boolean;
  phase: PlaybackPhase;
  ballProgress: number;
  speed: PlaybackSpeed;
  activeDelivery: DemoDeliveryEvent | null;
  activeCanonicalBallLabel: string | null;
  activeOverInProgress: number | null;
  lastCompletedEvent: LiveMatchEvent | null;
  latestFeedEvent: LiveMatchEvent | null;
  liveSnapshot: DeliveryScoreboardSnapshot;
  latestFeedSnapshot: DeliveryScoreboardSnapshot;
  recentEvents: LiveMatchEvent[];
  pauseVisual: () => void;
  resumeVisual: () => void;
  toggleVisualPause: () => void;
  replayLastCompleted: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  limitations: string[];
  reconciliationWarnings: string[];
}

export interface LivePlaybackCoreState {
  settledEvents: LiveMatchEvent[];
  pendingQueue: LiveMatchEvent[];
  animatingEvent: LiveMatchEvent | null;
  committedSnapshot: DeliveryScoreboardSnapshot;
  bowlerRegistry: Record<string, SnapshotBowlerState>;
  batterRegistry: Record<string, SnapshotBatterState>;
  processedKeys: ReadonlySet<string>;
  endOfOverKeys: ReadonlySet<string>;
  isVisualPaused: boolean;
  isReplayingLast: boolean;
  phase: PlaybackPhase;
  ballProgress: number;
  speed: PlaybackSpeed;
  connectionStatus: LiveConnectionStatus;
  providerLabel: string;
  lastUpdatedISO: string | null;
  errorMessage: string | null;
  limitations: string[];
  baselineWarnings: string[];
  hasIncompleteTelemetry: boolean;
  referenceInnings: {
    id: string;
    runs: number;
    wickets: number;
    overs: string;
  } | null;
}

export type LivePlaybackAction =
  | {
      type: 'RESET_MATCH';
      matchStatus: Match['status'];
      baselineSequence: DemoReplaySequence;
      providerLabel: string;
      referenceInnings: LivePlaybackCoreState['referenceInnings'];
    }
  | {
      type: 'INIT_BASELINE';
      matchId: string;
      initial: LiveFeedInitialState;
    }
  | {
      type: 'INGEST_EVENT';
      event: LiveMatchEvent;
    }
  | {
      type: 'STATUS_CHANGE';
      snapshot: LiveProviderSnapshot;
    }
  | {
      type: 'DEQUEUE_NEXT';
    }
  | {
      type: 'ADVANCE_PROGRESS';
      progress: number;
    }
  | {
      type: 'COMPLETE_ANIMATION';
    }
  | {
      type: 'TAB_HIDDEN';
    }
  | {
      type: 'PAUSE_VISUAL';
    }
  | {
      type: 'RESUME_VISUAL';
    }
  | {
      type: 'TOGGLE_VISUAL_PAUSE';
    }
  | {
      type: 'REPLAY_LAST';
    }
  | {
      type: 'SET_SPEED';
      speed: PlaybackSpeed;
    };

const DEFAULT_LIVE_DURATION_MS = 2200;

export function deriveLivePhaseFromProgress(progress: number): PlaybackPhase {
  if (progress <= 0) return 'idle';
  if (progress < 0.42) return 'bowling';
  if (progress < 0.92) return 'impact';
  return 'settled';
}

function buildRegistriesFromSequence(seq: DemoReplaySequence): {
  bowlers: Record<string, SnapshotBowlerState>;
  batters: Record<string, SnapshotBatterState>;
  endOfOverKeys: Set<string>;
} {
  const bowlers: Record<string, SnapshotBowlerState> = {};
  const batters: Record<string, SnapshotBatterState> = {};
  const endOfOverKeys = new Set<string>();

  const registerSnap = (snap: DeliveryScoreboardSnapshot | undefined) => {
    if (!snap) return;
    if (snap.bowler) bowlers[snap.bowler.name] = snap.bowler;
    if (snap.striker) batters[snap.striker.name] = snap.striker;
    if (snap.nonStriker) batters[snap.nonStriker.name] = snap.nonStriker;
  };

  registerSnap(seq.baselineSnapshot);
  seq.snapshotsAfterDelivery.forEach((snap, idx) => {
    registerSnap(snap);
    const curDel = seq.deliveries[idx];
    const nextDel = seq.deliveries[idx + 1];
    if (curDel && nextDel && curDel.overNumber !== nextDel.overNumber) {
      endOfOverKeys.add(`${seq.matchId}::${curDel.inningsId}::${curDel.overNumber}::${curDel.ballNumber}::${curDel.id}`);
    }
  });

  return { bowlers, batters, endOfOverKeys };
}

function advanceSnapshotWithRegistries(
  snapshot: DeliveryScoreboardSnapshot,
  event: LiveMatchEvent,
  bowlerRegistry: Record<string, SnapshotBowlerState>,
  batterRegistry: Record<string, SnapshotBatterState>,
  endOfOverKeys: ReadonlySet<string>,
): {
  nextSnapshot: DeliveryScoreboardSnapshot;
  nextBowlers: Record<string, SnapshotBowlerState>;
  nextBatters: Record<string, SnapshotBatterState>;
} {
  const del = event.delivery;
  const isBowlerSwitch = snapshot.bowler?.name !== del.bowlerName;
  const nextBowlerState = isBowlerSwitch
    ? bowlerRegistry[del.bowlerName] ?? null
    : null;

  const isStrikerMissing =
    snapshot.striker?.name !== del.strikerName &&
    snapshot.nonStriker?.name !== del.strikerName;
  const incomingBatter = isStrikerMissing
    ? batterRegistry[del.strikerName] ?? {
        name: del.strikerName,
        hand: del.strikerHand,
        runs: null,
        balls: null,
        fours: null,
        sixes: null,
        windowRuns: 0,
        windowBalls: 0,
        tallyStatus: 'window-only' as const,
      }
    : undefined;

  const endOfOverOverride = endOfOverKeys.has(event.eventKey)
    ? true
    : undefined;

  const nextSnapshot = applyDeliveryToSnapshot(snapshot, del, {
    nextBowlerState,
    incomingBatter,
    endOfOverOverride,
  });

  const nextBowlers = { ...bowlerRegistry };
  if (nextSnapshot.bowler) {
    nextBowlers[nextSnapshot.bowler.name] = nextSnapshot.bowler;
  }
  const nextBatters = { ...batterRegistry };
  if (nextSnapshot.striker) {
    nextBatters[nextSnapshot.striker.name] = nextSnapshot.striker;
  }
  if (nextSnapshot.nonStriker) {
    nextBatters[nextSnapshot.nonStriker.name] = nextSnapshot.nonStriker;
  }

  return { nextSnapshot, nextBowlers, nextBatters };
}

function commitLiveEvent(
  state: LivePlaybackCoreState,
  event: LiveMatchEvent,
): LivePlaybackCoreState {
  if (state.processedKeys.has(event.eventKey)) {
    return state;
  }

  const nextProcessed = new Set(state.processedKeys);
  nextProcessed.add(event.eventKey);

  const { nextSnapshot, nextBowlers, nextBatters } =
    advanceSnapshotWithRegistries(
      state.committedSnapshot,
      event,
      state.bowlerRegistry,
      state.batterRegistry,
      state.endOfOverKeys,
    );

  const notation = deriveCanonicalDeliveryNotation(
    state.committedSnapshot.legalBallsElapsed,
    event.delivery,
  );
  const stampedEvent: LiveMatchEvent = {
    ...event,
    canonicalBallNumber: notation.canonicalBallLabel,
    overInProgressNumber: notation.overInProgressNumber,
    hasSourceNotationConflict: notation.hasSourceNotationConflict,
    notationConflictReason: notation.conflictReason,
  };

  return {
    ...state,
    settledEvents: [...state.settledEvents, stampedEvent],
    committedSnapshot: nextSnapshot,
    bowlerRegistry: nextBowlers,
    batterRegistry: nextBatters,
    processedKeys: nextProcessed,
    hasIncompleteTelemetry:
      state.hasIncompleteTelemetry || Boolean(event.isIncompleteTelemetry),
  };
}

export function createInitialLiveCoreState(
  matchStatus: Match['status'],
  baselineSequence: DemoReplaySequence,
  providerLabel: string,
  referenceInnings: LivePlaybackCoreState['referenceInnings'],
): LivePlaybackCoreState {
  const { bowlers, batters, endOfOverKeys } =
    buildRegistriesFromSequence(baselineSequence);

  return {
    settledEvents: [],
    pendingQueue: [],
    animatingEvent: null,
    committedSnapshot: baselineSequence.baselineSnapshot,
    bowlerRegistry: bowlers,
    batterRegistry: batters,
    processedKeys: new Set<string>(),
    endOfOverKeys,
    isVisualPaused: false,
    isReplayingLast: false,
    phase: matchStatus === 'live' ? 'settled' : 'idle',
    ballProgress: 1,
    speed: 1,
    connectionStatus:
      matchStatus === 'completed'
        ? 'disconnected'
        : matchStatus === 'upcoming'
          ? 'waiting'
          : 'demo',
    providerLabel,
    lastUpdatedISO: null,
    errorMessage: null,
    limitations: baselineSequence.limitations,
    baselineWarnings: baselineSequence.dataQualityWarnings,
    hasIncompleteTelemetry: false,
    referenceInnings,
  };
}

export function livePlaybackReducer(
  state: LivePlaybackCoreState,
  action: LivePlaybackAction,
): LivePlaybackCoreState {
  switch (action.type) {
    case 'RESET_MATCH': {
      return createInitialLiveCoreState(
        action.matchStatus,
        action.baselineSequence,
        action.providerLabel,
        action.referenceInnings,
      );
    }

    case 'INIT_BASELINE': {
      const { baselineSequence, preloadedSettledCount } = action.initial;
      const safePreload = Math.max(
        0,
        Math.min(baselineSequence.deliveries.length, preloadedSettledCount),
      );
      const { bowlers, batters, endOfOverKeys } =
        buildRegistriesFromSequence(baselineSequence);

      const processed = new Set<string>();
      const preloadedEvents: LiveMatchEvent[] = baselineSequence.deliveries
        .slice(0, safePreload)
        .map((del, idx) => {
          const key = `${action.matchId}::${del.inningsId}::${del.overNumber}::${del.ballNumber}::${del.id}`;
          processed.add(key);
          const beforeSnap =
            idx === 0
              ? baselineSequence.baselineSnapshot
              : baselineSequence.snapshotsAfterDelivery[idx - 1];
          const notation = deriveCanonicalDeliveryNotation(
            beforeSnap.legalBallsElapsed,
            del,
          );
          return {
            eventKey: key,
            sourceEventId: del.id,
            sequenceOrder: del.index,
            matchId: action.matchId,
            inningsId: del.inningsId,
            timestampISO: new Date().toISOString(),
            delivery: del,
            canonicalBallNumber: notation.canonicalBallLabel,
            overInProgressNumber: notation.overInProgressNumber,
            hasSourceNotationConflict: notation.hasSourceNotationConflict,
            notationConflictReason: notation.conflictReason,
            sourceKind: 'authored-demo',
            isDemoSimulation: true,
          };
        });

      const startSnapshot =
        safePreload > 0
          ? baselineSequence.snapshotsAfterDelivery[safePreload - 1]
          : baselineSequence.baselineSnapshot;

      // Seed registries accurately only up to safePreload so future bowler spells start at their true prior tally
      const preloadBowlers: Record<string, SnapshotBowlerState> = { ...bowlers };
      const preloadBatters: Record<string, SnapshotBatterState> = { ...batters };
      // Restore initial pre-window baseline for bowlers who only bowl AFTER safePreload
      const bowledBeforePreload = new Set(
        preloadedEvents.map((e) => e.delivery.bowlerName),
      );
      if (baselineSequence.baselineSnapshot.bowler) {
        const b = baselineSequence.baselineSnapshot.bowler;
        if (!bowledBeforePreload.has(b.name)) {
          preloadBowlers[b.name] = b;
        }
      }
      // Also inspect baseline sequence deliveries BEFORE any bowler's first delivery
      // Wait: seed prior spell for bowlers entering after safePreload from the snapshot just BEFORE their first appearance
      baselineSequence.deliveries.forEach((del, idx) => {
        if (idx >= safePreload && !bowledBeforePreload.has(del.bowlerName)) {
          // Reverse-compute the bowler's tally at start of `del` from snapshotsAfterDelivery[idx] minus `del`
          const after = baselineSequence.snapshotsAfterDelivery[idx];
          if (after?.bowler && after.bowler.name === del.bowlerName) {
            const runsOnDel =
              del.runsOffBat + (del.outcome === 'leg-bye' ? 0 : del.extras);
            const wktOnDel =
              del.outcome === 'wicket' &&
              !/run out/i.test(del.dismissalType ?? '')
                ? 1
                : 0;
            const legalOnDel = del.isLegalDelivery ? 1 : 0;
            const prevLegal =
              after.bowler.legalBalls !== null
                ? Math.max(0, after.bowler.legalBalls - legalOnDel)
                : null;
            const prevWindowLegal = Math.max(
              0,
              after.bowler.windowLegalBalls - legalOnDel,
            );
            const formatOvers = (balls: number) =>
              `${Math.floor(balls / 6)}.${balls % 6}`;
            preloadBowlers[del.bowlerName] = {
              ...after.bowler,
              legalBalls: prevLegal,
              overs: prevLegal !== null ? formatOvers(prevLegal) : null,
              runs:
                after.bowler.runs !== null
                  ? Math.max(0, after.bowler.runs - runsOnDel)
                  : null,
              wickets:
                after.bowler.wickets !== null
                  ? Math.max(0, after.bowler.wickets - wktOnDel)
                  : null,
              windowLegalBalls: prevWindowLegal,
              windowOvers: formatOvers(prevWindowLegal),
              windowRuns: Math.max(0, after.bowler.windowRuns - runsOnDel),
              windowWickets: Math.max(
                0,
                after.bowler.windowWickets - wktOnDel,
              ),
            };
            bowledBeforePreload.add(del.bowlerName);
          }
        }
      });

      if (startSnapshot.bowler) {
        preloadBowlers[startSnapshot.bowler.name] = startSnapshot.bowler;
      }
      if (startSnapshot.striker) {
        preloadBatters[startSnapshot.striker.name] = startSnapshot.striker;
      }
      if (startSnapshot.nonStriker) {
        preloadBatters[startSnapshot.nonStriker.name] = startSnapshot.nonStriker;
      }

      return {
        ...state,
        settledEvents: preloadedEvents,
        pendingQueue: [],
        animatingEvent: null,
        committedSnapshot: startSnapshot,
        bowlerRegistry: preloadBowlers,
        batterRegistry: preloadBatters,
        processedKeys: processed,
        endOfOverKeys,
        isReplayingLast: false,
        ballProgress: 1,
        phase: preloadedEvents.length > 0 ? 'settled' : 'idle',
        limitations: baselineSequence.limitations,
        baselineWarnings: baselineSequence.dataQualityWarnings,
        hasIncompleteTelemetry: false,
      };
    }

    case 'INGEST_EVENT': {
      // Deduplicate against BOTH processedKeys AND currently animating event AND queued events
      const seenWithActive = new Set(state.processedKeys);
      if (state.animatingEvent) {
        seenWithActive.add(state.animatingEvent.eventKey);
      }

      const merged = mergeIncomingLiveEvents(
        state.pendingQueue,
        seenWithActive,
        [action.event],
      );

      if (merged.rejectedReasons.length > 0) {
        return {
          ...state,
          errorMessage: merged.rejectedReasons[0],
        };
      }

      if (merged.acceptedKeys.length === 0) {
        return state;
      }

      return {
        ...state,
        pendingQueue: merged.queue,
        errorMessage: null,
        hasIncompleteTelemetry:
          state.hasIncompleteTelemetry ||
          Boolean(action.event.isIncompleteTelemetry),
      };
    }

    case 'STATUS_CHANGE': {
      return {
        ...state,
        connectionStatus: action.snapshot.status,
        providerLabel: action.snapshot.providerLabel,
        lastUpdatedISO: action.snapshot.lastUpdatedISO,
        errorMessage: action.snapshot.errorMessage,
      };
    }

    case 'DEQUEUE_NEXT': {
      if (
        state.isVisualPaused ||
        state.animatingEvent !== null ||
        state.isReplayingLast ||
        state.pendingQueue.length === 0
      ) {
        return state;
      }

      const [nextEv, ...rest] = state.pendingQueue;
      return {
        ...state,
        pendingQueue: rest,
        animatingEvent: nextEv,
        ballProgress: 0,
        phase: 'bowling',
      };
    }

    case 'ADVANCE_PROGRESS': {
      const clamped = Math.max(0, Math.min(1, action.progress));
      const nextPhase = deriveLivePhaseFromProgress(clamped);
      if (clamped < 1) {
        return {
          ...state,
          ballProgress: clamped,
          phase: nextPhase,
        };
      }

      // Animation reached 100%: commit animating event atomically into settledEvents & committedSnapshot
      let nextState: LivePlaybackCoreState = {
        ...state,
        ballProgress: 1,
        phase: 'settled',
        isReplayingLast: false,
      };

      if (state.animatingEvent) {
        nextState = commitLiveEvent(nextState, state.animatingEvent);
        nextState = {
          ...nextState,
          animatingEvent: null,
        };
      }

      return nextState;
    }

    case 'COMPLETE_ANIMATION': {
      return livePlaybackReducer(state, {
        type: 'ADVANCE_PROGRESS',
        progress: 1,
      });
    }

    case 'TAB_HIDDEN': {
      let nextState: LivePlaybackCoreState = {
        ...state,
        isReplayingLast: false,
        ballProgress: 1,
        phase: state.settledEvents.length > 0 || state.animatingEvent ? 'settled' : 'idle',
      };

      if (state.animatingEvent) {
        nextState = commitLiveEvent(nextState, state.animatingEvent);
        nextState = {
          ...nextState,
          animatingEvent: null,
        };
      }

      return nextState;
    }

    case 'PAUSE_VISUAL':
      return {
        ...state,
        isVisualPaused: true,
      };

    case 'RESUME_VISUAL':
      return {
        ...state,
        isVisualPaused: false,
      };

    case 'TOGGLE_VISUAL_PAUSE':
      return {
        ...state,
        isVisualPaused: !state.isVisualPaused,
      };

    case 'REPLAY_LAST': {
      if (state.settledEvents.length === 0 || state.animatingEvent !== null) {
        return state;
      }
      return {
        ...state,
        isVisualPaused: false,
        isReplayingLast: true,
        ballProgress: 0,
        phase: 'bowling',
      };
    }

    case 'SET_SPEED':
      return {
        ...state,
        speed: action.speed,
      };

    default:
      return state;
  }
}

export function computeLiveSnapshotPair(state: LivePlaybackCoreState): {
  displayedSnapshot: DeliveryScoreboardSnapshot;
  latestFeedSnapshot: DeliveryScoreboardSnapshot;
  latestFeedEvent: LiveMatchEvent | null;
  activeCanonicalBallLabel: string | null;
  activeOverInProgress: number | null;
} {
  // Displayed snapshot advances at impact for an incoming live ball,
  // and NEVER regresses backwards during Replay Last Ball or tab switches.
  let displayedSnapshot = state.committedSnapshot;
  if (
    state.animatingEvent &&
    state.phase !== 'idle' &&
    state.phase !== 'bowling'
  ) {
    displayedSnapshot = advanceSnapshotWithRegistries(
      state.committedSnapshot,
      state.animatingEvent,
      state.bowlerRegistry,
      state.batterRegistry,
      state.endOfOverKeys,
    ).nextSnapshot;
  }

  let activeCanonicalBallLabel: string | null = null;
  let activeOverInProgress: number | null = null;
  if (state.animatingEvent) {
    const activeNotation = deriveCanonicalDeliveryNotation(
      state.committedSnapshot.legalBallsElapsed,
      state.animatingEvent.delivery,
    );
    activeCanonicalBallLabel = activeNotation.canonicalBallLabel;
    activeOverInProgress = activeNotation.overInProgressNumber;
  } else if (state.settledEvents.length > 0) {
    const lastSettled = state.settledEvents[state.settledEvents.length - 1];
    activeCanonicalBallLabel =
      lastSettled.canonicalBallNumber ??
      lastSettled.delivery.canonicalBallNumber ??
      lastSettled.delivery.ballNumber;
    activeOverInProgress =
      lastSettled.overInProgressNumber ??
      lastSettled.delivery.overInProgressNumber ??
      null;
  }

  // Latest feed snapshot folds committedSnapshot over animatingEvent + pendingQueue
  let feedSnap = state.committedSnapshot;
  let feedBowlers = state.bowlerRegistry;
  let feedBatters = state.batterRegistry;
  let latestFeedStamped: LiveMatchEvent | null = null;
  const queuedOrActive: LiveMatchEvent[] = [
    ...(state.animatingEvent ? [state.animatingEvent] : []),
    ...state.pendingQueue,
  ];

  queuedOrActive.forEach((ev) => {
    const notation = deriveCanonicalDeliveryNotation(
      feedSnap.legalBallsElapsed,
      ev.delivery,
    );
    const stepped = advanceSnapshotWithRegistries(
      feedSnap,
      ev,
      feedBowlers,
      feedBatters,
      state.endOfOverKeys,
    );
    feedSnap = stepped.nextSnapshot;
    feedBowlers = stepped.nextBowlers;
    feedBatters = stepped.nextBatters;
    latestFeedStamped = {
      ...ev,
      canonicalBallNumber: notation.canonicalBallLabel,
      overInProgressNumber: notation.overInProgressNumber,
      hasSourceNotationConflict: notation.hasSourceNotationConflict,
      notationConflictReason: notation.conflictReason,
    };
  });

  const latestFeedEvent =
    latestFeedStamped ??
    (state.settledEvents.length > 0
      ? state.settledEvents[state.settledEvents.length - 1]
      : null);

  return {
    displayedSnapshot,
    latestFeedSnapshot: feedSnap,
    latestFeedEvent,
    activeCanonicalBallLabel,
    activeOverInProgress,
  };
}

export function buildLiveReconciliationWarnings(
  state: LivePlaybackCoreState,
  latestFeedSnapshot: DeliveryScoreboardSnapshot,
): string[] {
  const warnings = [...state.baselineWarnings];

  if (state.hasIncompleteTelemetry) {
    const msg =
      'One or more incoming live events had incomplete trajectory/commentary telemetry; neutral pitch coordinates applied.';
    if (!warnings.includes(msg)) warnings.push(msg);
  }

  const oneBasedEvents = state.settledEvents.filter(
    (ev) =>
      ev.hasSourceNotationConflict &&
      ev.notationConflictReason?.includes('1-based over label'),
  );
  if (oneBasedEvents.length > 0) {
    const first = oneBasedEvents[0];
    const latest = oneBasedEvents[oneBasedEvents.length - 1];
    const srcSpan =
      first.delivery.ballNumber === latest.delivery.ballNumber
        ? `"${latest.delivery.ballNumber}"`
        : `"${first.delivery.ballNumber}–${latest.delivery.ballNumber}"`;
    const canSpan =
      first.canonicalBallNumber === latest.canonicalBallNumber
        ? `"${latest.canonicalBallNumber ?? ''}"`
        : `"${first.canonicalBallNumber ?? ''}–${latest.canonicalBallNumber ?? ''}"`;
    const msg = `Source commentary uses 1-based over notation (${srcSpan}) while innings overs count completed overs (${canSpan}); Live 3D aligns delivery labels to scoreboard overs cleanly without changing scores.`;
    if (!warnings.includes(msg)) warnings.push(msg);
  }

  const positionMismatchEvents = state.settledEvents.filter(
    (ev) =>
      ev.hasSourceNotationConflict &&
      !ev.notationConflictReason?.includes('1-based over label'),
  );
  if (positionMismatchEvents.length > 0) {
    const latestMismatch =
      positionMismatchEvents[positionMismatchEvents.length - 1];
    const msg = `Source delivery label "${latestMismatch.delivery.ballNumber}" conflicts with legal-ball progression ("${latestMismatch.canonicalBallNumber ?? ''}"); canonical ball positions are displayed without altering scores or tallies.`;
    if (!warnings.includes(msg)) warnings.push(msg);
  }

  // Check if full received feed aligns with reference innings scorecard once caught up
  if (
    state.referenceInnings &&
    state.settledEvents.length > 0 &&
    state.pendingQueue.length === 0 &&
    state.animatingEvent === null
  ) {
    const ref = state.referenceInnings;
    const scoreMismatch =
      latestFeedSnapshot.teamRuns !== ref.runs ||
      latestFeedSnapshot.teamWickets !== ref.wickets ||
      latestFeedSnapshot.overs !== ref.overs;
    if (scoreMismatch) {
      const msg = `Live event sequence currently totals ${latestFeedSnapshot.teamRuns ?? '?'}/${latestFeedSnapshot.teamWickets ?? '?'} (${latestFeedSnapshot.overs ?? '?'} ov), which does not reconcile with scorecard ${ref.runs}/${ref.wickets} (${ref.overs} ov).`;
      if (!warnings.includes(msg)) warnings.push(msg);
    }
  }

  return warnings;
}

export function useLiveDeliveryPlayback({
  match,
  centreData,
  teamsById,
  isActiveTab,
  provider,
  deliveryDurationMs = DEFAULT_LIVE_DURATION_MS,
}: UseLiveDeliveryPlaybackOptions): LiveDeliveryPlaybackState {
  const defaultProvider = useMemo(
    () => createSampleLiveMatchEventProvider(),
    [],
  );
  const activeProvider = provider ?? defaultProvider;

  const fallbackBaseline = useMemo(
    () => buildDemoReplaySequence(match, centreData, teamsById),
    [match, centreData, teamsById],
  );

  const referenceInnings = useMemo(() => {
    const targetInn =
      centreData?.inningsDetails.find((i) => i.id === fallbackBaseline.inningsId) ??
      centreData?.inningsDetails.find((i) => i.isBatting) ??
      centreData?.inningsDetails[centreData.inningsDetails.length - 1];
    if (!targetInn) return null;
    return {
      id: targetInn.id,
      runs: targetInn.runs,
      wickets: targetInn.wickets,
      overs: targetInn.overs,
    };
  }, [centreData, fallbackBaseline.inningsId]);

  const [state, dispatch] = useReducer(livePlaybackReducer, undefined, () =>
    createInitialLiveCoreState(
      match.status,
      fallbackBaseline,
      activeProvider.displayName,
      referenceInnings,
    ),
  );

  const rafIdRef = useRef<number | null>(null);
  const runTokenRef = useRef<number>(0);
  const progressRef = useRef<number>(state.ballProgress);
  progressRef.current = state.ballProgress;

  const cancelRaf = useCallback(() => {
    runTokenRef.current += 1;
    if (rafIdRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  // Subscribe cleanly once per match + provider; survives tab switching without duplicating subscriptions
  useEffect(() => {
    cancelRaf();
    dispatch({
      type: 'RESET_MATCH',
      matchStatus: match.status,
      baselineSequence: fallbackBaseline,
      providerLabel: activeProvider.displayName,
      referenceInnings,
    });

    const unsubscribe = activeProvider.subscribe(
      match,
      centreData,
      teamsById,
      {
        onInitializeBaseline: (initial) => {
          dispatch({
            type: 'INIT_BASELINE',
            matchId: match.id,
            initial,
          });
        },
        onEvent: (incomingEvent) => {
          dispatch({
            type: 'INGEST_EVENT',
            event: incomingEvent,
          });
        },
        onStatusChange: (snap) => {
          dispatch({
            type: 'STATUS_CHANGE',
            snapshot: snap,
          });
        },
      },
    );

    return () => {
      cancelRaf();
      unsubscribe();
    };
  }, [
    match,
    centreData,
    teamsById,
    activeProvider,
    fallbackBaseline,
    referenceInnings,
    cancelRaf,
  ]);

  // Settle any in-flight live animation when switching offscreen without dropping queued deliveries
  useEffect(() => {
    if (!isActiveTab) {
      cancelRaf();
      dispatch({ type: 'TAB_HIDDEN' });
    }
  }, [isActiveTab, cancelRaf]);

  // Dequeue next queued delivery whenever active, unpaused, and idle
  useEffect(() => {
    if (
      !isActiveTab ||
      state.isVisualPaused ||
      state.animatingEvent !== null ||
      state.isReplayingLast ||
      state.pendingQueue.length === 0
    ) {
      return;
    }
    dispatch({ type: 'DEQUEUE_NEXT' });
  }, [
    isActiveTab,
    state.isVisualPaused,
    state.animatingEvent,
    state.isReplayingLast,
    state.pendingQueue.length,
  ]);

  const activeRunKey = state.animatingEvent
    ? `live:${state.animatingEvent.eventKey}`
    : state.isReplayingLast
      ? 'replay:last'
      : 'none';

  useEffect(() => {
    if (activeRunKey === 'none' || !isActiveTab || state.isVisualPaused) {
      return;
    }

    cancelRaf();
    const token = ++runTokenRef.current;
    let lastTimestamp: number | null = null;

    const tick = (now: number) => {
      if (runTokenRef.current !== token) return;
      if (lastTimestamp === null) {
        lastTimestamp = now;
      }
      const elapsedMs = Math.max(0, now - lastTimestamp);
      lastTimestamp = now;

      const delta = (elapsedMs * state.speed) / deliveryDurationMs;
      const nextProgress = Math.min(1, progressRef.current + delta);
      progressRef.current = nextProgress;

      dispatch({ type: 'ADVANCE_PROGRESS', progress: nextProgress });

      if (nextProgress < 1) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      rafIdRef.current = window.requestAnimationFrame(tick);
    }

    return () => {
      cancelRaf();
    };
  }, [
    activeRunKey,
    isActiveTab,
    state.isVisualPaused,
    state.speed,
    deliveryDurationMs,
    cancelRaf,
  ]);

  const pauseVisual = useCallback(() => {
    cancelRaf();
    dispatch({ type: 'PAUSE_VISUAL' });
  }, [cancelRaf]);

  const resumeVisual = useCallback(() => {
    dispatch({ type: 'RESUME_VISUAL' });
  }, []);

  const toggleVisualPause = useCallback(() => {
    if (!state.isVisualPaused) {
      cancelRaf();
    }
    dispatch({ type: 'TOGGLE_VISUAL_PAUSE' });
  }, [state.isVisualPaused, cancelRaf]);

  const replayLastCompleted = useCallback(() => {
    if (state.settledEvents.length === 0 || state.animatingEvent !== null) {
      return;
    }
    cancelRaf();
    dispatch({ type: 'REPLAY_LAST' });
  }, [state.settledEvents.length, state.animatingEvent, cancelRaf]);

  const setSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    dispatch({ type: 'SET_SPEED', speed: nextSpeed });
  }, []);

  const lastCompletedEvent =
    state.settledEvents.length > 0
      ? state.settledEvents[state.settledEvents.length - 1]
      : null;

  const {
    displayedSnapshot,
    latestFeedSnapshot,
    latestFeedEvent,
    activeCanonicalBallLabel,
    activeOverInProgress,
  } = useMemo(() => computeLiveSnapshotPair(state), [state]);

  const activeDelivery = useMemo(() => {
    const rawDel = state.animatingEvent
      ? state.animatingEvent.delivery
      : lastCompletedEvent?.delivery ?? null;
    if (!rawDel) return null;
    return {
      ...rawDel,
      canonicalBallNumber:
        activeCanonicalBallLabel ?? rawDel.canonicalBallNumber,
      overInProgressNumber:
        activeOverInProgress ?? rawDel.overInProgressNumber,
    };
  }, [
    state.animatingEvent,
    lastCompletedEvent,
    activeCanonicalBallLabel,
    activeOverInProgress,
  ]);

  const reconciliationWarnings = useMemo(
    () => buildLiveReconciliationWarnings(state, latestFeedSnapshot),
    [state, latestFeedSnapshot],
  );

  const isAnimating =
    Boolean(state.animatingEvent || state.isReplayingLast) &&
    !state.isVisualPaused;

  const isDisplayBehindFeed =
    state.pendingQueue.length > 0 ||
    (state.isVisualPaused && state.animatingEvent !== null);

  return {
    connectionStatus: state.connectionStatus,
    providerLabel: state.providerLabel,
    isDemoProvider: activeProvider.isDemoProvider,
    lastUpdatedISO: state.lastUpdatedISO,
    errorMessage: state.errorMessage,
    isVisualPaused: state.isVisualPaused,
    isAnimating,
    isReplayingLast: state.isReplayingLast,
    isWaitingForDelivery:
      !isAnimating &&
      state.pendingQueue.length === 0 &&
      (state.connectionStatus === 'waiting' || state.connectionStatus === 'demo'),
    pendingQueueCount: state.pendingQueue.length,
    isDisplayBehindFeed,
    phase: state.phase,
    ballProgress: state.ballProgress,
    speed: state.speed,
    activeDelivery,
    activeCanonicalBallLabel,
    activeOverInProgress,
    lastCompletedEvent,
    latestFeedEvent,
    liveSnapshot: displayedSnapshot,
    latestFeedSnapshot,
    recentEvents: state.settledEvents.slice(-8),
    pauseVisual,
    resumeVisual,
    toggleVisualPause,
    replayLastCompleted,
    setSpeed,
    limitations: state.limitations,
    reconciliationWarnings,
  };
}
