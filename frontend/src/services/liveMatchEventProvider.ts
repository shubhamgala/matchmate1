import type {
  DemoDeliveryEvent,
  DemoReplaySequence,
  DemoTrajectoryParams,
  LiveConnectionStatus,
  LiveMatchEvent,
  LiveProviderSnapshot,
  Match,
  MatchCentreData,
  Team,
} from '../types/cricket';
import {
  buildDemoReplaySequence,
  deriveVisualTrajectoryParams,
} from './deliveryPlaybackEngine';

export interface LiveFeedInitialState {
  baselineSequence: DemoReplaySequence;
  preloadedSettledCount: number;
}

export interface LiveProviderCallbacks {
  onInitializeBaseline: (initial: LiveFeedInitialState) => void;
  onEvent: (event: LiveMatchEvent) => void;
  onStatusChange: (snapshot: LiveProviderSnapshot) => void;
}

export interface LiveMatchEventProvider {
  readonly id: string;
  readonly displayName: string;
  readonly isDemoProvider: boolean;
  subscribe: (
    match: Match,
    centreData: MatchCentreData | undefined,
    teamsById: Record<string, Team>,
    callbacks: LiveProviderCallbacks,
  ) => () => void;
}

export interface SampleLiveProviderOptions {
  /** Number of trailing authored deliveries held back to stream live into the 3D view. */
  streamTailCount?: number;
  /** Interval in milliseconds between simulated sample arrivals. */
  emissionIntervalMs?: number;
  /** Short delay before the first streamed ball arrives. */
  initialDelayMs?: number;
}

/**
 * Builds a deterministic, collision-resistant identity key for delivery deduplication.
 * Does not rely on mutable array indices.
 */
export function buildLiveEventKey(params: {
  matchId: string;
  inningsId: string;
  overNumber: number;
  ballNumber: string;
  sourceEventId: string;
}): string {
  return `${params.matchId}::${params.inningsId}::${params.overNumber}::${params.ballNumber}::${params.sourceEventId}`;
}

export function compareLiveEvents(a: LiveMatchEvent, b: LiveMatchEvent): number {
  if (a.delivery.overNumber !== b.delivery.overNumber) {
    return a.delivery.overNumber - b.delivery.overNumber;
  }
  if (a.sequenceOrder !== b.sequenceOrder) {
    return a.sequenceOrder - b.sequenceOrder;
  }
  return a.eventKey.localeCompare(b.eventKey);
}

function buildNeutralTrajectory(delivery: Partial<DemoDeliveryEvent>): DemoTrajectoryParams {
  return deriveVisualTrajectoryParams({
    seed: `neutral:${delivery.inningsId ?? 'inn'}:${delivery.ballNumber ?? '0.0'}:${delivery.outcome ?? 'dot'}`,
    outcome: delivery.outcome ?? 'dot',
    runsOffBat: delivery.runsOffBat ?? 0,
    batterHand: delivery.strikerHand ?? 'RHB',
    commentaryText: '', // Neutral line/stance: avoids inventing an aggressive shot when telemetry is absent
  });
}

export function validateAndNormalizeLiveEvent(
  raw: unknown,
): { valid: true; event: LiveMatchEvent } | { valid: false; reason: string } {
  if (typeof raw !== 'object' || raw === null) {
    return { valid: false, reason: 'Live event payload must be an object.' };
  }

  const candidate = raw as Partial<LiveMatchEvent>;
  if (
    typeof candidate.matchId !== 'string' ||
    !candidate.matchId.trim() ||
    typeof candidate.inningsId !== 'string' ||
    !candidate.inningsId.trim() ||
    typeof candidate.sourceEventId !== 'string' ||
    !candidate.sourceEventId.trim()
  ) {
    return { valid: false, reason: 'Missing required matchId, inningsId, or sourceEventId.' };
  }

  const rawDel = candidate.delivery as Partial<DemoDeliveryEvent> | undefined;
  if (
    !rawDel ||
    typeof rawDel.ballNumber !== 'string' ||
    !rawDel.ballNumber.trim() ||
    typeof rawDel.outcome !== 'string'
  ) {
    return { valid: false, reason: 'Delivery payload is missing ballNumber or outcome.' };
  }

  const overNumber =
    typeof rawDel.overNumber === 'number' && Number.isFinite(rawDel.overNumber)
      ? rawDel.overNumber
      : Math.max(1, Number.parseInt(rawDel.ballNumber.split('.')[0] ?? '1', 10) || 1);

  const hasCompleteTrajectory = Boolean(
    rawDel.trajectory &&
      rawDel.trajectory.bouncePoint &&
      rawDel.trajectory.shotType &&
      typeof rawDel.trajectory.shotDirectionDeg === 'number',
  );

  const safeTrajectory: DemoTrajectoryParams = hasCompleteTrajectory
    ? (rawDel.trajectory as DemoTrajectoryParams)
    : buildNeutralTrajectory(rawDel);

  const safeTotalRuns =
    typeof rawDel.totalDeliveryRuns === 'number'
      ? rawDel.totalDeliveryRuns
      : (rawDel.runsOffBat ?? 0) + (rawDel.extras ?? 0);

  const normalizedDelivery: DemoDeliveryEvent = {
    index: typeof rawDel.index === 'number' ? rawDel.index : 0,
    id: rawDel.id ?? candidate.sourceEventId,
    inningsId: candidate.inningsId,
    inningsLabel: rawDel.inningsLabel ?? 'Live Innings',
    overNumber,
    ballNumber: rawDel.ballNumber,
    legalBallInOver:
      typeof rawDel.legalBallInOver === 'number'
        ? rawDel.legalBallInOver
        : Math.max(1, Number.parseInt(rawDel.ballNumber.split('.')[1] ?? '1', 10) || 1),
    isLegalDelivery:
      typeof rawDel.isLegalDelivery === 'boolean'
        ? rawDel.isLegalDelivery
        : rawDel.outcome !== 'wide' && rawDel.outcome !== 'no-ball',
    strikerName: rawDel.strikerName?.trim() || 'Striker (Unavailable)',
    strikerHand: rawDel.strikerHand === 'LHB' ? 'LHB' : 'RHB',
    nonStrikerName: rawDel.nonStrikerName?.trim() || 'Non-Striker (Unavailable)',
    nonStrikerHand: rawDel.nonStrikerHand === 'LHB' ? 'LHB' : 'RHB',
    bowlerName: rawDel.bowlerName?.trim() || 'Bowler (Unavailable)',
    bowlerStyle: rawDel.bowlerStyle,
    battingTeamId: rawDel.battingTeamId ?? '',
    bowlingTeamId: rawDel.bowlingTeamId ?? '',
    runsOffBat: typeof rawDel.runsOffBat === 'number' ? rawDel.runsOffBat : 0,
    extras: typeof rawDel.extras === 'number' ? rawDel.extras : 0,
    extrasType: rawDel.extrasType,
    totalDeliveryRuns: safeTotalRuns,
    outcome: rawDel.outcome,
    dismissalType: rawDel.dismissalType,
    dismissedBatterName: rawDel.dismissedBatterName,
    commentaryText:
      rawDel.commentaryText?.trim() ||
      `Delivery ${rawDel.ballNumber}: ${rawDel.outcome.toUpperCase()} recorded (commentary details incomplete).`,
    trajectory: safeTrajectory,
    sourceType: rawDel.sourceType ?? 'authored',
    isAuthoredDelivery: rawDel.isAuthoredDelivery ?? true,
    isDemoSimulation: true,
  };

  const eventKey =
    typeof candidate.eventKey === 'string' && candidate.eventKey.trim()
      ? candidate.eventKey
      : buildLiveEventKey({
          matchId: candidate.matchId,
          inningsId: candidate.inningsId,
          overNumber,
          ballNumber: rawDel.ballNumber,
          sourceEventId: candidate.sourceEventId,
        });

  return {
    valid: true,
    event: {
      eventKey,
      sourceEventId: candidate.sourceEventId,
      sequenceOrder:
        typeof candidate.sequenceOrder === 'number' ? candidate.sequenceOrder : 0,
      matchId: candidate.matchId,
      inningsId: candidate.inningsId,
      timestampISO: candidate.timestampISO || new Date().toISOString(),
      delivery: normalizedDelivery,
      sourceKind: candidate.sourceKind ?? 'authored-demo',
      isIncompleteTelemetry: !hasCompleteTrajectory || candidate.isIncompleteTelemetry,
      isDemoSimulation:
        typeof candidate.isDemoSimulation === 'boolean' ? candidate.isDemoSimulation : true,
    },
  };
}

export interface MergeLiveEventsResult {
  queue: LiveMatchEvent[];
  acceptedKeys: string[];
  duplicateKeys: string[];
  rejectedReasons: string[];
}

/**
 * Pure event-queue ingestion utility: validates, deduplicates via composite eventKey,
 * and preserves cricket-chronological delivery ordering.
 */
export function mergeIncomingLiveEvents(
  existingQueue: LiveMatchEvent[],
  alreadySeenKeys: ReadonlySet<string>,
  incomingBatch: unknown[],
): MergeLiveEventsResult {
  const queueKeys = new Set(existingQueue.map((e) => e.eventKey));
  const acceptedKeys: string[] = [];
  const duplicateKeys: string[] = [];
  const rejectedReasons: string[] = [];
  const nextQueue = [...existingQueue];

  incomingBatch.forEach((raw) => {
    const check = validateAndNormalizeLiveEvent(raw);
    if (!check.valid) {
      rejectedReasons.push(check.reason);
      return;
    }

    const ev = check.event;
    if (alreadySeenKeys.has(ev.eventKey) || queueKeys.has(ev.eventKey)) {
      duplicateKeys.push(ev.eventKey);
      return;
    }

    queueKeys.add(ev.eventKey);
    acceptedKeys.push(ev.eventKey);
    nextQueue.push(ev);
  });

  nextQueue.sort(compareLiveEvents);

  return {
    queue: nextQueue,
    acceptedKeys,
    duplicateKeys,
    rejectedReasons,
  };
}

export function createSampleLiveMatchEventProvider(
  options: SampleLiveProviderOptions = {},
): LiveMatchEventProvider {
  const streamTailCount = options.streamTailCount ?? 3;
  const emissionIntervalMs = options.emissionIntervalMs ?? 4200;
  const initialDelayMs = options.initialDelayMs ?? 380;

  return {
    id: 'sample-demo-live-provider',
    displayName: 'DEMO LIVE FEED · SAMPLE MATCH DATA',
    isDemoProvider: true,

    subscribe(match, centreData, teamsById, callbacks) {
      let disposed = false;
      const timerIds: ReturnType<typeof setTimeout>[] = [];

      const pushStatus = (
        status: LiveConnectionStatus,
        errorMessage: string | null = null,
      ) => {
        if (disposed) return;
        callbacks.onStatusChange({
          status,
          providerLabel: 'DEMO LIVE FEED · SAMPLE MATCH DATA',
          isDemoProvider: true,
          lastUpdatedISO: new Date().toISOString(),
          errorMessage,
        });
      };

      const replaySeq = buildDemoReplaySequence(match, centreData, teamsById);

      // Guard: non-live matches never emit fabricated live streams
      if (match.status === 'completed') {
        callbacks.onInitializeBaseline({
          baselineSequence: replaySeq,
          preloadedSettledCount: replaySeq.deliveries.length,
        });
        pushStatus('disconnected');
        return () => {
          disposed = true;
        };
      }

      if (match.status === 'upcoming' || replaySeq.sourceKind !== 'authored-partial-window') {
        callbacks.onInitializeBaseline({
          baselineSequence: replaySeq,
          preloadedSettledCount: 0,
        });
        pushStatus('waiting');
        return () => {
          disposed = true;
        };
      }

      const totalAuthored = replaySeq.deliveries.length;
      const tailSize = Math.min(totalAuthored, Math.max(1, streamTailCount));
      const preloadedCount = Math.max(0, totalAuthored - tailSize);

      callbacks.onInitializeBaseline({
        baselineSequence: replaySeq,
        preloadedSettledCount: preloadedCount,
      });

      const tailEvents: LiveMatchEvent[] = replaySeq.deliveries
        .slice(preloadedCount)
        .map((del) => ({
          eventKey: buildLiveEventKey({
            matchId: match.id,
            inningsId: del.inningsId,
            overNumber: del.overNumber,
            ballNumber: del.ballNumber,
            sourceEventId: del.id,
          }),
          sourceEventId: del.id,
          sequenceOrder: del.index,
          matchId: match.id,
          inningsId: del.inningsId,
          timestampISO: new Date().toISOString(),
          delivery: del,
          sourceKind: 'authored-demo',
          isDemoSimulation: true,
        }));

      if (tailEvents.length === 0) {
        pushStatus('waiting');
        return () => {
          disposed = true;
        };
      }

      pushStatus('demo');

      const emitStep = (idx: number) => {
        if (disposed || idx >= tailEvents.length) {
          if (!disposed) pushStatus('waiting');
          return;
        }

        pushStatus('updating');
        callbacks.onEvent({
          ...tailEvents[idx],
          timestampISO: new Date().toISOString(),
        });

        const isLast = idx === tailEvents.length - 1;
        const statusHoldMs = Math.min(420, emissionIntervalMs);
        const postTimer = globalThis.setTimeout(() => {
          if (disposed) return;
          pushStatus(isLast ? 'waiting' : 'demo');
          if (!isLast) {
            const nextTimer = globalThis.setTimeout(() => emitStep(idx + 1), emissionIntervalMs);
            timerIds.push(nextTimer);
          }
        }, statusHoldMs);
        timerIds.push(postTimer);
      };

      const startTimer = globalThis.setTimeout(() => emitStep(0), initialDelayMs);
      timerIds.push(startTimer);

      return () => {
        disposed = true;
        timerIds.forEach((id) => globalThis.clearTimeout(id));
      };
    },
  };
}
