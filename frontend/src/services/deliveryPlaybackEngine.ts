import { getBatContactNorm, getZoneAngleDeg } from '../data/shotMapBuilder';
import {
  deriveCanonicalDeliveryNotation,
  formatBallsToOvers,
  parseOversToBalls,
  type CanonicalDeliveryNotation,
} from './cricketNotation';

export {
  deriveCanonicalDeliveryNotation,
  formatBallsToOvers,
  parseOversToBalls,
  type CanonicalDeliveryNotation,
};
import type {
  BatterInnings,
  BattingHand,
  BowlerSpell,
  CommentaryDelivery,
  DeliveryScoreboardSnapshot,
  DemoDeliveryEvent,
  DemoReplaySequence,
  DemoTrajectoryParams,
  FieldZone,
  InningsDetail,
  Match,
  MatchCentreData,
  MatchFormat,
  OverCommentaryGroup,
  OverSourceComposition,
  PitchLengthZone,
  PitchLineZone,
  PlaybackOutcome,
  PlaybackPhase,
  ReplayOverGroup,
  ReplayReconciliationStatus,
  ShotType,
  SnapshotBatterState,
  SnapshotBowlerState,
  SnapshotTallyStatus,
  Team,
} from '../types/cricket';

export interface BuildDemoReplayOptions {
  inningsId?: string;
}

export interface ApplyDeliveryOptions {
  incomingBatter?: SnapshotBatterState | null;
  nextBowlerState?: SnapshotBowlerState | null;
  endOfOverOverride?: boolean;
}

interface ParsedOverScore {
  runs: number;
  wickets: number;
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// Canonical notation helpers are defined once in ./cricketNotation and re-exported above.

function parseScoreAfterOver(scoreStr: string): ParsedOverScore | null {
  const match = /(\d+)\s*\/\s*(\d+)/.exec(scoreStr);
  if (!match) return null;
  return {
    runs: Number.parseInt(match[1], 10),
    wickets: Number.parseInt(match[2], 10),
  };
}

function parseBallNumber(ballNumber: string): { over: number; ball: number } {
  const [overRaw, ballRaw = '1'] = ballNumber.split('.');
  return {
    over: Math.max(1, Number.parseInt(overRaw, 10) || 1),
    ball: Math.max(1, Number.parseInt(ballRaw, 10) || 1),
  };
}

function getMaxInningsBalls(format: MatchFormat): number | null {
  if (format === 'T20I' || format === 'T20') return 120;
  if (format === 'ODI') return 300;
  return null;
}

function computeRequiredRunRate(
  target: number | undefined,
  teamRuns: number | null,
  legalBallsElapsed: number,
  format: MatchFormat,
): { targetRemaining: number | null; requiredRunRate: string | null } {
  if (target === undefined || teamRuns === null) {
    return { targetRemaining: null, requiredRunRate: null };
  }
  const targetRemaining = Math.max(0, target - teamRuns);
  if (targetRemaining === 0) {
    return { targetRemaining: 0, requiredRunRate: '0.00' };
  }
  const maxBalls = getMaxInningsBalls(format);
  if (maxBalls === null) {
    return { targetRemaining, requiredRunRate: null };
  }
  const ballsRemaining = Math.max(0, maxBalls - legalBallsElapsed);
  if (ballsRemaining === 0) {
    return { targetRemaining, requiredRunRate: null };
  }
  return {
    targetRemaining,
    requiredRunRate: ((targetRemaining * 6) / ballsRemaining).toFixed(2),
  };
}

function computeCurrentRunRate(teamRuns: number | null, legalBalls: number): string | null {
  if (teamRuns === null) return null;
  if (legalBalls <= 0) return '0.00';
  return ((teamRuns * 6) / legalBalls).toFixed(2);
}

function normalizeCommentaryOutcome(del: CommentaryDelivery): {
  outcome: PlaybackOutcome;
  isLegalDelivery: boolean;
  runsOffBat: number;
  extras: number;
  extrasType?: 'wide' | 'no-ball' | 'leg-bye';
  totalDeliveryRuns: number;
} {
  const extrasUpper = del.extrasLabel?.toUpperCase();
  if (del.outcome === 'WD' || extrasUpper === 'WD') {
    const extras = Math.max(1, del.runs);
    return {
      outcome: 'wide',
      isLegalDelivery: false,
      runsOffBat: 0,
      extras,
      extrasType: 'wide',
      totalDeliveryRuns: extras,
    };
  }
  if (del.outcome === 'NB' || extrasUpper === 'NB') {
    const total = Math.max(1, del.runs);
    const runsOffBat = Math.max(0, total - 1);
    return {
      outcome: 'no-ball',
      isLegalDelivery: false,
      runsOffBat,
      extras: 1,
      extrasType: 'no-ball',
      totalDeliveryRuns: total,
    };
  }
  if (del.outcome === 'LB' || extrasUpper === 'LB') {
    const extras = Math.max(1, del.runs);
    return {
      outcome: 'leg-bye',
      isLegalDelivery: true,
      runsOffBat: 0,
      extras,
      extrasType: 'leg-bye',
      totalDeliveryRuns: extras,
    };
  }
  if (del.outcome === 'W' || del.isWicket) {
    return {
      outcome: 'wicket',
      isLegalDelivery: true,
      runsOffBat: 0,
      extras: 0,
      totalDeliveryRuns: 0,
    };
  }

  const runsOffBat = Math.max(0, del.runs);
  const outcome: PlaybackOutcome =
    runsOffBat === 6
      ? '6'
      : runsOffBat === 4
        ? '4'
        : runsOffBat === 3
          ? '3'
          : runsOffBat === 2
            ? '2'
            : runsOffBat === 1
              ? '1'
              : 'dot';

  return {
    outcome,
    isLegalDelivery: true,
    runsOffBat,
    extras: 0,
    totalDeliveryRuns: runsOffBat,
  };
}

function getDeliveryPillLabel(outcome: PlaybackOutcome, totalRuns: number): string {
  switch (outcome) {
    case 'dot':
      return '0';
    case 'wicket':
      return 'W';
    case 'wide':
      return totalRuns > 1 ? `${totalRuns}WD` : 'WD';
    case 'no-ball':
      return totalRuns > 1 ? `${totalRuns}NB` : 'NB';
    case 'leg-bye':
      return `${totalRuns}LB`;
    default:
      return outcome;
  }
}

const ZONE_KEYWORDS: { pattern: RegExp; zone: FieldZone; shotType: ShotType }[] = [
  { pattern: /long-on/i, zone: 'Long-On', shotType: 'On Drive' },
  { pattern: /long-off/i, zone: 'Long-Off', shotType: 'Straight Drive' },
  { pattern: /mid-wicket/i, zone: 'Mid-Wicket', shotType: 'Pull Shot' },
  { pattern: /extra cover|cover-point|cover/i, zone: 'Cover', shotType: 'Cover Drive' },
  { pattern: /backward point|point/i, zone: 'Point', shotType: 'Cut Shot' },
  { pattern: /deep third|short third|third/i, zone: 'Third Man', shotType: 'Cut Shot' },
  { pattern: /fine leg/i, zone: 'Fine Leg', shotType: 'Leg Glance' },
  { pattern: /square leg/i, zone: 'Square Leg', shotType: 'Flick' },
  { pattern: /straight/i, zone: 'Straight', shotType: 'Straight Drive' },
];

/**
 * Derives deterministic visual simulation coordinates for 3D / 2D rendering.
 * These parameters are synthetic visual approximations — never real ball-tracking data.
 */
export function deriveVisualTrajectoryParams(input: {
  seed: string;
  outcome: PlaybackOutcome;
  runsOffBat: number;
  batterHand: BattingHand;
  bowlerStyle?: string;
  commentaryText?: string;
}): DemoTrajectoryParams {
  const h = deterministicHash(input.seed);
  const offSign = input.batterHand === 'RHB' ? 1 : -1;

  // Pick pitch length/line consistently with outcome & text hints
  const text = input.commentaryText ?? '';
  let length: PitchLengthZone = 'Good Length';
  if (/yorker/i.test(text)) length = 'Yorker';
  else if (/short|bouncer|pull|hook|cut/i.test(text)) length = 'Short';
  else if (/half-volley|overpitched|tossed up|full|drive/i.test(text) || input.outcome === '6') {
    length = 'Full';
  } else if (input.outcome === 'wide') {
    length = 'Good Length';
  }

  let line: PitchLineZone = 'Off Stump';
  if (input.outcome === 'wide' || /down the leg|leg stump|pads|hip|leg/i.test(text)) {
    line = 'Leg Side';
  } else if (/outside off|width/i.test(text)) {
    line = 'Outside Off';
  } else if (/middle/i.test(text)) {
    line = 'Middle';
  } else {
    const lines: PitchLineZone[] = ['Outside Off', 'Off Stump', 'Middle', 'Leg Side'];
    line = lines[h % lines.length];
  }

  const lengthY: Record<PitchLengthZone, number> = {
    Short: 0.34 + ((h % 5) - 2) * 0.02,
    'Good Length': 0.58 + ((h % 5) - 2) * 0.02,
    Full: 0.79 + ((h % 4) - 1) * 0.02,
    Yorker: 0.93,
  };

  const lineX: Record<PitchLineZone, number> = {
    'Outside Off': 0.56 * offSign,
    'Off Stump': 0.24 * offSign,
    Middle: 0.02 * offSign,
    'Leg Side': (input.outcome === 'wide' ? -0.78 : -0.45) * offSign,
  };

  // Match field zone & shot type from commentary hints or deterministic hash
  let zone: FieldZone = 'Cover';
  let shotType: ShotType = 'Forward Defense';

  const matchedKeyword = ZONE_KEYWORDS.find((k) => k.pattern.test(text));
  if (matchedKeyword) {
    zone = matchedKeyword.zone;
    shotType = input.outcome === '6' ? 'Lofted Shot' : matchedKeyword.shotType;
  } else if (input.outcome === '6') {
    const zones: FieldZone[] = ['Long-On', 'Mid-Wicket', 'Long-Off', 'Square Leg'];
    zone = zones[h % zones.length];
    shotType = 'Lofted Shot';
  } else if (input.outcome === '4') {
    const pairs: { z: FieldZone; s: ShotType }[] = [
      { z: 'Cover', s: 'Cover Drive' },
      { z: 'Straight', s: 'Straight Drive' },
      { z: 'Mid-Wicket', s: 'Pull Shot' },
      { z: 'Point', s: 'Cut Shot' },
    ];
    const picked = pairs[h % pairs.length];
    zone = picked.z;
    shotType = picked.s;
  } else if (input.outcome === 'wicket') {
    zone = /slip|edge|keeper/i.test(text) ? 'Third Man' : 'Straight';
    shotType = /slip|edge/i.test(text) ? 'Edge' : 'Leave / Miss';
  } else if (input.outcome === 'wide' || input.outcome === 'dot') {
    zone = 'Straight';
    shotType = /shoulders|beats|wide|missed/i.test(text) ? 'Leave / Miss' : 'Forward Defense';
  } else if (input.outcome === 'leg-bye') {
    zone = 'Fine Leg';
    shotType = 'Leg Glance';
  } else {
    const pairs: { z: FieldZone; s: ShotType }[] = [
      { z: 'Cover', s: 'Cover Drive' },
      { z: 'Long-On', s: 'On Drive' },
      { z: 'Mid-Wicket', s: 'Flick' },
      { z: 'Third Man', s: 'Cut Shot' },
    ];
    const picked = pairs[h % pairs.length];
    zone = picked.z;
    shotType = picked.s;
  }

  const baseDeg = getZoneAngleDeg(zone, input.batterHand);
  const spread = (h % 13) - 6;
  const shotDirectionDeg = (baseDeg + spread + 360) % 360;
  const rad = ((shotDirectionDeg - 90) * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);

  const distanceRatio =
    input.outcome === '6'
      ? 1.08 + (h % 3) * 0.02
      : input.outcome === '4'
        ? 0.99
        : input.outcome === '3'
          ? 0.84
          : input.outcome === '2'
            ? 0.68
            : input.outcome === '1' || input.outcome === 'leg-bye' || input.outcome === 'no-ball'
              ? 0.44 + (h % 3) * 0.05
              : input.outcome === 'wicket'
                ? /slip|edge|caught/i.test(text)
                  ? 0.22
                  : 0.04
                : input.outcome === 'wide'
                  ? 0.03
                  : shotType === 'Leave / Miss'
                    ? 0.04
                    : 0.16;

  const shotElevationDeg =
    input.outcome === '6'
      ? 34 + (h % 10)
      : input.outcome === '4'
        ? 8 + (h % 9)
        : input.outcome === 'wicket' && shotType === 'Edge'
          ? 22
          : input.outcome === '1' || input.outcome === '2' || input.outcome === '3'
            ? 6 + (h % 6)
            : 2;

  const contactNorm = getBatContactNorm(input.batterHand);
  const landingPoint = {
    xNorm: Number((contactNorm.xNorm + dx * distanceRatio * 0.85).toFixed(4)),
    yNorm: Number((contactNorm.yNorm + dy * distanceRatio * 0.85).toFixed(4)),
  };

  const isLeftArm = Boolean(input.bowlerStyle && /left-arm/i.test(input.bowlerStyle));
  const releaseXNorm = isLeftArm ? -0.34 : 0.34;

  return {
    seed: input.seed,
    releasePoint: {
      xNorm: releaseXNorm,
      yMeters: -9.85,
      zMeters: 2.08 + (h % 5) * 0.04,
    },
    bouncePoint: {
      xNorm: lineX[line],
      yNorm: lengthY[length],
      length,
      line,
    },
    contactPoint: {
      xNorm: contactNorm.xNorm,
      yNorm: contactNorm.yNorm,
      zMeters: length === 'Short' ? 1.12 : length === 'Yorker' ? 0.16 : 0.64,
    },
    shotDirectionDeg,
    shotElevationDeg,
    distanceRatio,
    landingPoint,
    shotType,
    fieldZone: zone,
    isMeasuredTrackingData: false,
    isDemoSimulation: true,
  };
}

/**
 * Pure cricket-rule state transition: applies one delivery onto the preceding scoreboard snapshot.
 */
export function applyDeliveryToSnapshot(
  prev: DeliveryScoreboardSnapshot,
  delivery: DemoDeliveryEvent,
  options: ApplyDeliveryOptions = {},
): DeliveryScoreboardSnapshot {
  const nextRuns = prev.teamRuns !== null ? prev.teamRuns + delivery.totalDeliveryRuns : null;
  const isWicket = delivery.outcome === 'wicket';
  const nextWickets = prev.teamWickets !== null ? prev.teamWickets + (isWicket ? 1 : 0) : null;
  const nextLegalBalls = prev.legalBallsElapsed + (delivery.isLegalDelivery ? 1 : 0);
  const nextOvers = formatBallsToOvers(nextLegalBalls);

  const isWide = delivery.outcome === 'wide';
  const isLegBye = delivery.outcome === 'leg-bye';

  // Striker updates (wides do not count as a legal ball faced or runs off bat)
  const strikerFacedDelta = isWide ? 0 : 1;
  const strikerRunsDelta = delivery.runsOffBat;
  const fourDelta = strikerRunsDelta === 4 ? 1 : 0;
  const sixDelta = strikerRunsDelta === 6 ? 1 : 0;

  let activeStriker = prev.striker;
  let activeNonStriker = prev.nonStriker;
  if (activeStriker && activeStriker.name !== delivery.strikerName) {
    if (activeNonStriker && activeNonStriker.name === delivery.strikerName) {
      const swap = activeStriker;
      activeStriker = activeNonStriker;
      activeNonStriker = swap;
    } else if (options.incomingBatter && options.incomingBatter.name === delivery.strikerName) {
      activeStriker = { ...options.incomingBatter, isOut: false };
    }
  }

  let updatedStriker: SnapshotBatterState | null = activeStriker
    ? {
        ...activeStriker,
        runs:
          activeStriker.runs !== null ? activeStriker.runs + strikerRunsDelta : null,
        balls:
          activeStriker.balls !== null ? activeStriker.balls + strikerFacedDelta : null,
        fours:
          activeStriker.fours !== null ? activeStriker.fours + fourDelta : null,
        sixes:
          activeStriker.sixes !== null ? activeStriker.sixes + sixDelta : null,
        windowRuns: activeStriker.windowRuns + strikerRunsDelta,
        windowBalls: activeStriker.windowBalls + strikerFacedDelta,
        isOut: isWicket ? true : activeStriker.isOut,
      }
    : null;

  // Handle dismissal -> bring incoming batter if available
  if (isWicket && options.incomingBatter) {
    updatedStriker = { ...options.incomingBatter, isOut: false };
  }

  let updatedNonStriker: SnapshotBatterState | null = activeNonStriker
    ? { ...activeNonStriker }
    : null;

  // Crossed runs swap strike:
  // On wide or no-ball, the 1-run penalty extra does not involve batters crossing; only ran runs swap ends.
  const crossedRuns = isWicket
    ? 0
    : isWide || delivery.outcome === 'no-ball'
      ? Math.max(0, delivery.totalDeliveryRuns - 1)
      : delivery.totalDeliveryRuns;
  const oddRunSwap = crossedRuns % 2 === 1;
  const completedStandardOver =
    delivery.isLegalDelivery && nextLegalBalls > 0 && nextLegalBalls % 6 === 0;
  const endOfOverSwap =
    options.endOfOverOverride !== undefined
      ? options.endOfOverOverride
      : completedStandardOver;

  if (oddRunSwap !== endOfOverSwap && updatedStriker && updatedNonStriker) {
    const temp = updatedStriker;
    updatedStriker = updatedNonStriker;
    updatedNonStriker = temp;
  }

  // Bowler updates (leg-byes do not count against bowler runs; wides/no-balls do)
  const bowlerBase = options.nextBowlerState
    ? options.nextBowlerState
    : prev.bowler && prev.bowler.name === delivery.bowlerName
      ? prev.bowler
      : {
          name: delivery.bowlerName,
          overs: null,
          legalBalls: null,
          runs: null,
          wickets: null,
          windowOvers: '0.0',
          windowLegalBalls: 0,
          windowRuns: 0,
          windowWickets: 0,
          tallyStatus: 'window-only' as SnapshotTallyStatus,
        };

  const bowlerRunsDelta = delivery.runsOffBat + (isLegBye ? 0 : delivery.extras);
  const bowlerLegalDelta = delivery.isLegalDelivery ? 1 : 0;
  const isRunOut = Boolean(
    delivery.dismissalType && /run out/i.test(delivery.dismissalType),
  );
  const bowlerWicketDelta = isWicket && !isRunOut ? 1 : 0;
  const nextBowlerWindowLegal = bowlerBase.windowLegalBalls + bowlerLegalDelta;
  const nextBowlerTotalLegal =
    bowlerBase.legalBalls !== null ? bowlerBase.legalBalls + bowlerLegalDelta : null;

  const updatedBowler: SnapshotBowlerState = {
    ...bowlerBase,
    legalBalls: nextBowlerTotalLegal,
    overs: nextBowlerTotalLegal !== null ? formatBallsToOvers(nextBowlerTotalLegal) : null,
    runs: bowlerBase.runs !== null ? bowlerBase.runs + bowlerRunsDelta : null,
    wickets: bowlerBase.wickets !== null ? bowlerBase.wickets + bowlerWicketDelta : null,
    windowLegalBalls: nextBowlerWindowLegal,
    windowOvers: formatBallsToOvers(nextBowlerWindowLegal),
    windowRuns: bowlerBase.windowRuns + bowlerRunsDelta,
    windowWickets: bowlerBase.windowWickets + bowlerWicketDelta,
  };

  const formatMaxGuess: MatchFormat = prev.target ? 'T20I' : 'TEST';
  const rrrInfo = computeRequiredRunRate(
    prev.target,
    nextRuns,
    nextLegalBalls,
    formatMaxGuess,
  );

  const notation = deriveCanonicalDeliveryNotation(prev.legalBallsElapsed, delivery);

  const pill = {
    id: delivery.id,
    ballNumber: notation.canonicalBallLabel,
    sourceBallNumber: delivery.ballNumber,
    outcome: delivery.outcome,
    label: getDeliveryPillLabel(delivery.outcome, delivery.totalDeliveryRuns),
    totalRuns: delivery.totalDeliveryRuns,
  };

  return {
    snapshotIndex: delivery.index,
    inningsId: delivery.inningsId,
    battingTeamId: delivery.battingTeamId,
    bowlingTeamId: delivery.bowlingTeamId,
    teamRuns: nextRuns,
    teamWickets: nextWickets,
    overs: nextOvers,
    legalBallsElapsed: nextLegalBalls,
    currentRunRate: computeCurrentRunRate(nextRuns, nextLegalBalls),
    target: prev.target,
    targetRemaining: rrrInfo.targetRemaining,
    requiredRunRate: rrrInfo.requiredRunRate,
    striker: updatedStriker,
    nonStriker: updatedNonStriker,
    bowler: updatedBowler,
    recentDeliveries: [...prev.recentDeliveries, pill].slice(-8),
    verificationStatus: prev.verificationStatus,
    notes: prev.notes,
  };
}

function findSquadStyle(
  centreData: MatchCentreData,
  teamId: string,
  playerName: string,
): string | undefined {
  return centreData.playingXI[teamId]?.find((p) => p.name === playerName)?.style;
}

function findBatterInfo(
  innings: InningsDetail,
  name: string,
): BatterInnings | undefined {
  return innings.batters.find((b) => b.name === name);
}

function findBowlerInfo(
  innings: InningsDetail,
  name: string,
): BowlerSpell | undefined {
  return innings.bowlers.find((bw) => bw.name === name);
}

function pickPartnerForAuthoredWindow(
  innings: InningsDetail,
  deliveries: CommentaryDelivery[],
  firstStrikerName: string,
): { name: string; hand: BattingHand } {
  const appearingNames = Array.from(new Set(deliveries.map((d) => d.batter)));
  const otherAppearing = appearingNames.find((name) => name !== firstStrikerName);
  if (otherAppearing) {
    const found = findBatterInfo(innings, otherAppearing);
    return { name: otherAppearing, hand: found?.battingHand ?? 'RHB' };
  }

  // Fallback to partnership or non-out batter from scorecard (e.g., Alex Carey in AUS over 94)
  const notOutOther = innings.batters.find(
    (b) => !b.isOut && b.name !== firstStrikerName,
  );
  if (notOutOther) {
    return { name: notOutOther.name, hand: notOutOther.battingHand };
  }

  const lastStand = innings.partnerships[innings.partnerships.length - 1];
  if (lastStand) {
    const partnerName =
      lastStand.batterOne === firstStrikerName
        ? lastStand.batterTwo
        : lastStand.batterOne;
    const found = findBatterInfo(innings, partnerName);
    return { name: partnerName, hand: found?.battingHand ?? 'RHB' };
  }

  return { name: 'Non-Striker', hand: 'RHB' };
}

function buildAuthoredLiveReplay(
  match: Match,
  centreData: MatchCentreData,
  innings: InningsDetail,
  overGroups: OverCommentaryGroup[],
): DemoReplaySequence {
  const sortedGroups = [...overGroups].sort(
    (a, b) => a.overNumber - b.overNumber,
  );
  const flatRaw: {
    group: OverCommentaryGroup;
    del: CommentaryDelivery;
    isLastInGroup: boolean;
  }[] = [];

  sortedGroups.forEach((group, gIdx) => {
    group.deliveries.forEach((del, dIdx) => {
      const isLastInGroup =
        dIdx === group.deliveries.length - 1 && gIdx < sortedGroups.length - 1;
      flatRaw.push({ group, del, isLastInGroup });
    });
  });

  const limitations: string[] = [];
  const totalOverRuns = sortedGroups.reduce((sum, g) => sum + g.runsInOver, 0);
  const totalOverWkts = sortedGroups.reduce((sum, g) => sum + g.wicketsInOver, 0);

  // Determine exact verified ending & starting team score from scoreAfterOver / InningsDetail
  const lastGroupScore = parseScoreAfterOver(
    sortedGroups[sortedGroups.length - 1]?.scoreAfterOver ?? '',
  );
  const endRuns = lastGroupScore?.runs ?? innings.runs;
  const endWickets = lastGroupScore?.wickets ?? innings.wickets;

  const normalizedDeliveries = flatRaw.map(({ del }) =>
    normalizeCommentaryOutcome(del),
  );
  const windowRunsSum = normalizedDeliveries.reduce(
    (sum, n) => sum + n.totalDeliveryRuns,
    0,
  );
  const windowWicketsSum = normalizedDeliveries.filter(
    (n) => n.outcome === 'wicket',
  ).length;
  const windowLegalBalls = normalizedDeliveries.filter(
    (n) => n.isLegalDelivery,
  ).length;

  const startTeamRuns = Math.max(0, endRuns - totalOverRuns);
  const startTeamWickets = Math.max(0, endWickets - totalOverWkts);

  if (windowRunsSum !== totalOverRuns) {
    limitations.push(
      `Sum of authored deliveries (${windowRunsSum}) differs slightly from over-banner total (${totalOverRuns}).`,
    );
  }

  const endInningsLegalBalls = parseOversToBalls(innings.overs);
  const startLegalBalls = Math.max(0, endInningsLegalBalls - windowLegalBalls);

  const firstBallParsed = parseBallNumber(flatRaw[0]?.del.ballNumber ?? '1.1');
  const lastGroup = sortedGroups[sortedGroups.length - 1];
  const lastGroupLegalCount = lastGroup.deliveries.filter(
    (d) => normalizeCommentaryOutcome(d).isLegalDelivery,
  ).length;

  const startsMidOver = firstBallParsed.ball > 1;
  const endsMidOver =
    lastGroupLegalCount < 6 &&
    endWickets < 10 &&
    !(match.target !== undefined && endRuns >= match.target);
  const isPartialOverWindow = startsMidOver || endsMidOver || sortedGroups.length < 3;

  // Check for authored overs that have fewer than 6 legal balls (e.g., m-live-2 over 15 has 5 legal + 1 WD)
  sortedGroups.forEach((g, idx) => {
    if (idx < sortedGroups.length - 1) {
      const legalInOver = g.deliveries.filter(
        (d) => normalizeCommentaryOutcome(d).isLegalDelivery,
      ).length;
      if (legalInOver < 6) {
        limitations.push(
          `Over ${g.overNumber} in authored commentary contains ${legalInOver} legal deliveries plus extras without fabricating an unlisted ball.`,
        );
      }
    }
  });

  if (startsMidOver || endsMidOver) {
    limitations.push(
      `Authored ball-by-ball commentary only covers ${flatRaw[0].del.ballNumber}–${flatRaw[flatRaw.length - 1].del.ballNumber} (partial over window).`,
    );
  }

  const allBattersInWindow = new Set(flatRaw.map(({ del }) => del.batter));
  const firstStrikerName = flatRaw[0].del.batter;
  const firstPartner = pickPartnerForAuthoredWindow(
    innings,
    flatRaw.map((item) => item.del),
    firstStrikerName,
  );

  // Reconstruct per-batter window deltas and verify against final InningsDetail scorecard
  const batterStatesByName = new Map<string, SnapshotBatterState>();
  allBattersInWindow.add(firstPartner.name);

  allBattersInWindow.forEach((batterName) => {
    const scorecardBatter = findBatterInfo(innings, batterName);
    const hand: BattingHand = scorecardBatter?.battingHand ?? 'RHB';

    let wRuns = 0;
    let wBalls = 0;
    let wFours = 0;
    let wSixes = 0;

    flatRaw.forEach(({ del }) => {
      if (del.batter !== batterName) return;
      const norm = normalizeCommentaryOutcome(del);
      wRuns += norm.runsOffBat;
      if (norm.isLegalDelivery || norm.outcome === 'no-ball') wBalls += 1;
      if (norm.runsOffBat === 4) wFours += 1;
      if (norm.runsOffBat === 6) wSixes += 1;
    });

    const canReconcile =
      scorecardBatter !== undefined &&
      endRuns === innings.runs &&
      scorecardBatter.runs - wRuns >= 0 &&
      scorecardBatter.balls - wBalls >= 0 &&
      scorecardBatter.fours - wFours >= 0 &&
      scorecardBatter.sixes - wSixes >= 0;

    if (scorecardBatter && endRuns === innings.runs && !canReconcile) {
      limitations.push(
        `${batterName}'s scorecard tally (${scorecardBatter.runs}r / ${scorecardBatter.balls}b) conflicts with authored commentary deltas (${wRuns}r / ${wBalls}b); showing window-only tally to avoid fabricated stats.`,
      );
    }

    batterStatesByName.set(batterName, {
      name: batterName,
      hand,
      runs: canReconcile ? scorecardBatter.runs - wRuns : null,
      balls: canReconcile ? scorecardBatter.balls - wBalls : null,
      fours: canReconcile ? scorecardBatter.fours - wFours : null,
      sixes: canReconcile ? scorecardBatter.sixes - wSixes : null,
      windowRuns: 0,
      windowBalls: 0,
      tallyStatus: canReconcile ? 'reconstructed' : 'window-only',
      isOut: false,
    });
  });

  // Reconstruct per-bowler starting spells cleanly if reconcilable
  const bowlerStatesByName = new Map<string, SnapshotBowlerState>();
  const bowlersInWindow = Array.from(new Set(flatRaw.map(({ del }) => del.bowler)));

  bowlersInWindow.forEach((bowlerName) => {
    const scorecardBowler = findBowlerInfo(innings, bowlerName);
    let bwRuns = 0;
    let bwLegal = 0;
    let bwWkts = 0;

    flatRaw.forEach(({ del }) => {
      if (del.bowler !== bowlerName) return;
      const norm = normalizeCommentaryOutcome(del);
      bwRuns += norm.runsOffBat + (norm.outcome === 'leg-bye' ? 0 : norm.extras);
      if (norm.isLegalDelivery) bwLegal += 1;
      if (norm.outcome === 'wicket' && !/run out/i.test(del.dismissalType ?? '')) {
        bwWkts += 1;
      }
    });

    const endBowlLegal = scorecardBowler
      ? parseOversToBalls(scorecardBowler.overs)
      : -1;
    const canReconcileBowler =
      scorecardBowler !== undefined &&
      endRuns === innings.runs &&
      endBowlLegal - bwLegal >= 0 &&
      scorecardBowler.runs - bwRuns >= 0 &&
      scorecardBowler.wickets - bwWkts >= 0;

    const startBowlLegal = canReconcileBowler ? endBowlLegal - bwLegal : null;

    bowlerStatesByName.set(bowlerName, {
      name: bowlerName,
      legalBalls: startBowlLegal,
      overs: startBowlLegal !== null ? formatBallsToOvers(startBowlLegal) : null,
      runs: canReconcileBowler ? scorecardBowler.runs - bwRuns : null,
      wickets: canReconcileBowler ? scorecardBowler.wickets - bwWkts : null,
      windowOvers: '0.0',
      windowLegalBalls: 0,
      windowRuns: 0,
      windowWickets: 0,
      tallyStatus: canReconcileBowler ? 'reconstructed' : 'window-only',
    });
  });

  // Build DemoDeliveryEvent[]
  const deliveries: DemoDeliveryEvent[] = flatRaw.map(({ group, del }, idx) => {
    const norm = normalizeCommentaryOutcome(del);
    const batterHand =
      findBatterInfo(innings, del.batter)?.battingHand ?? 'RHB';
    const bowlerStyle = findSquadStyle(
      centreData,
      innings.bowlingTeamId,
      del.bowler,
    );
    const nonStrikerName =
      del.batter === firstStrikerName
        ? firstPartner.name
        : Array.from(allBattersInWindow).find((n) => n !== del.batter) ??
          firstPartner.name;
    const nonStrikerHand =
      findBatterInfo(innings, nonStrikerName)?.battingHand ?? firstPartner.hand;

    const ballParsed = parseBallNumber(del.ballNumber);
    const seed = `${match.id}:${innings.id}:${del.id}:${del.ballNumber}`;

    return {
      index: idx,
      id: del.id,
      inningsId: innings.id,
      inningsLabel: innings.label,
      overNumber: group.overNumber,
      ballNumber: del.ballNumber,
      legalBallInOver: ballParsed.ball,
      isLegalDelivery: norm.isLegalDelivery,
      strikerName: del.batter,
      strikerHand: batterHand,
      nonStrikerName,
      nonStrikerHand,
      bowlerName: del.bowler,
      bowlerStyle,
      battingTeamId: innings.battingTeamId,
      bowlingTeamId: innings.bowlingTeamId,
      runsOffBat: norm.runsOffBat,
      extras: norm.extras,
      extrasType: norm.extrasType,
      totalDeliveryRuns: norm.totalDeliveryRuns,
      outcome: norm.outcome,
      dismissalType: del.dismissalType,
      dismissedBatterName:
        norm.outcome === 'wicket' ? del.batter : undefined,
      commentaryText: del.text,
      trajectory: deriveVisualTrajectoryParams({
        seed,
        outcome: norm.outcome,
        runsOffBat: norm.runsOffBat,
        batterHand,
        bowlerStyle,
        commentaryText: del.text,
      }),
      sourceType: 'authored',
      isAuthoredDelivery: true,
      isDemoSimulation: true,
    };
  });

  const target =
    innings.inningsNumber === 2 && match.target !== undefined
      ? match.target
      : undefined;
  const baseRrr = computeRequiredRunRate(
    target,
    startTeamRuns,
    startLegalBalls,
    match.format,
  );

  const baselineSnapshot: DeliveryScoreboardSnapshot = {
    snapshotIndex: -1,
    inningsId: innings.id,
    battingTeamId: innings.battingTeamId,
    bowlingTeamId: innings.bowlingTeamId,
    teamRuns: startTeamRuns,
    teamWickets: startTeamWickets,
    overs: formatBallsToOvers(startLegalBalls),
    legalBallsElapsed: startLegalBalls,
    currentRunRate: computeCurrentRunRate(startTeamRuns, startLegalBalls),
    target,
    targetRemaining: baseRrr.targetRemaining,
    requiredRunRate: baseRrr.requiredRunRate,
    striker: batterStatesByName.get(firstStrikerName) ?? null,
    nonStriker: batterStatesByName.get(firstPartner.name) ?? null,
    bowler: bowlerStatesByName.get(deliveries[0].bowlerName) ?? null,
    recentDeliveries: [],
    verificationStatus:
      windowRunsSum === totalOverRuns && windowWicketsSum === totalOverWkts
        ? 'reconstructed'
        : 'partial',
    notes: limitations,
  };

  // Step deterministically through every authored delivery preserving over boundaries
  const snapshotsAfterDelivery: DeliveryScoreboardSnapshot[] = [];
  let runningSnapshot = baselineSnapshot;

  deliveries.forEach((del, idx) => {
    const notation = deriveCanonicalDeliveryNotation(
      runningSnapshot.legalBallsElapsed,
      del,
    );
    deliveries[idx] = {
      ...del,
      canonicalBallNumber: notation.canonicalBallLabel,
      overInProgressNumber: notation.overInProgressNumber,
    };

    const isLastInOverGroup = flatRaw[idx].isLastInGroup;
    const prevBowlerName = runningSnapshot.bowler?.name;
    const nextBowlerState =
      del.bowlerName !== prevBowlerName
        ? bowlerStatesByName.get(del.bowlerName) ?? null
        : null;

    // Update running snapshot via cricket rules, with authored end-of-over awareness
    const next = applyDeliveryToSnapshot(runningSnapshot, deliveries[idx], {
      nextBowlerState,
      endOfOverOverride: isLastInOverGroup ? true : false,
    });

    // Preserve any target/format precision since applyDeliveryToSnapshot only gets snapshot
    const exactRrr = computeRequiredRunRate(
      target,
      next.teamRuns,
      next.legalBallsElapsed,
      match.format,
    );
    const finalized: DeliveryScoreboardSnapshot = {
      ...next,
      targetRemaining: exactRrr.targetRemaining,
      requiredRunRate: exactRrr.requiredRunRate,
    };

    if (finalized.bowler) {
      bowlerStatesByName.set(finalized.bowler.name, finalized.bowler);
    }
    snapshotsAfterDelivery.push(finalized);
    runningSnapshot = finalized;
  });

  const windowStartLabel = flatRaw[0].del.ballNumber;
  const windowEndLabel = flatRaw[flatRaw.length - 1].del.ballNumber;

  return {
    matchId: match.id,
    inningsId: innings.id,
    sourceKind: 'authored-partial-window',
    badgeLabel: 'DEMO SIMULATION',
    isPartialOverWindow,
    windowDescription: `Authored live window · ${innings.label} (${windowStartLabel}–${windowEndLabel})`,
    limitations,
    dataQualityWarnings: [...limitations],
    reconciliationStatus:
      windowRunsSum === totalOverRuns && windowWicketsSum === totalOverWkts
        ? 'reconciled'
        : 'partial-reconciled',
    authoredDeliveryCount: deliveries.length,
    syntheticDeliveryCount: 0,
    deliveries,
    baselineSnapshot,
    snapshotsAfterDelivery,
    isDemoSimulation: true,
  };
}

function detectReplayDataConflicts(
  match: Match,
  centreData: MatchCentreData,
  innings: InningsDetail,
): { warnings: string[]; exactBatterBallsConsistent: boolean } {
  const warnings: string[] = [];

  if (match.innings.length !== centreData.inningsDetails.length) {
    warnings.push(
      `Summary match.innings count (${match.innings.length}) differs from detailed scorecard count (${centreData.inningsDetails.length}).`,
    );
  } else {
    const idx = centreData.inningsDetails.findIndex((i) => i.id === innings.id);
    const sumInn = idx >= 0 ? match.innings[idx] : undefined;
    if (
      sumInn &&
      (sumInn.teamId !== innings.battingTeamId ||
        sumInn.runs !== innings.runs ||
        sumInn.wickets !== innings.wickets ||
        sumInn.overs !== innings.overs)
    ) {
      warnings.push(
        `${innings.label} summary disagrees with detailed scorecard figures.`,
      );
    }
  }

  const batterRunsSum = innings.batters.reduce((sum, b) => sum + b.runs, 0);
  if (batterRunsSum + innings.extras.total !== innings.runs) {
    warnings.push(
      `${innings.label}: batter runs + extras (${batterRunsSum + innings.extras.total}) differs from innings total (${innings.runs}).`,
    );
  }

  if (innings.partnerships.length > 0) {
    const partnershipSum = innings.partnerships.reduce((sum, p) => sum + p.totalRuns, 0);
    if (partnershipSum !== innings.runs) {
      warnings.push(
        `${innings.label}: synthetic partnership sum (${partnershipSum}) differs from innings total (${innings.runs}).`,
      );
    }
  }

  const totalLegalBalls = parseOversToBalls(innings.overs);
  const batterBallsSum = innings.batters.reduce((sum, b) => sum + b.balls, 0);
  const exactBatterBallsConsistent =
    batterBallsSum === totalLegalBalls + innings.extras.noBalls &&
    batterRunsSum + innings.extras.total === innings.runs;

  if (!exactBatterBallsConsistent && totalLegalBalls > 0) {
    warnings.push(
      `${innings.label}: scorecard batter balls (${batterBallsSum}) differ from bowled legal balls + no-balls (${totalLegalBalls + innings.extras.noBalls}); per-batter figures stay unverified showcase tallies.`,
    );
  }

  return { warnings, exactBatterBallsConsistent };
}

interface ScheduledSlot {
  overNumber: number;
  outcome: PlaybackOutcome;
  runsOffBat: number;
  extras: number;
  extrasType?: 'wide' | 'no-ball' | 'leg-bye';
  isLegalDelivery: boolean;
}

function distributeEvenIndices(totalSlots: number, count: number, seedOffset: number): number[] {
  if (count <= 0 || totalSlots <= 0) return [];
  const chosen: number[] = [];
  const used = new Set<number>();
  const step = totalSlots / count;
  for (let i = 0; i < count; i += 1) {
    let idx = Math.floor(i * step + (seedOffset % Math.max(1, Math.floor(step)))) % totalSlots;
    let attempts = 0;
    while (used.has(idx) && attempts < totalSlots) {
      idx = (idx + 1) % totalSlots;
      attempts += 1;
    }
    used.add(idx);
    chosen.push(idx);
  }
  return chosen;
}

function buildFullInningsHybridReplay(
  match: Match,
  centreData: MatchCentreData,
  innings: InningsDetail,
  authoredGroups: OverCommentaryGroup[],
): DemoReplaySequence {
  const seedBase = `${match.id}:${innings.id}`;
  const h = deterministicHash(seedBase);
  const totalLegalBalls = Math.max(1, parseOversToBalls(innings.overs));
  const totalOversCount = Math.max(1, Math.ceil(totalLegalBalls / 6));

  const { warnings } = detectReplayDataConflicts(match, centreData, innings);

  const authoredByOver = new Map<number, OverCommentaryGroup>();
  authoredGroups.forEach((g) => {
    if (g.overNumber >= 1 && g.overNumber <= totalOversCount && g.deliveries.length > 0) {
      authoredByOver.set(g.overNumber, g);
    }
  });

  let authoredRuns = 0;
  let authoredWickets = 0;
  let authoredLegal = 0;
  let authoredFours = 0;
  let authoredSixes = 0;
  let authoredWides = 0;
  let authoredNoBalls = 0;
  let authoredLegByes = 0;

  authoredByOver.forEach((group) => {
    group.deliveries.forEach((del) => {
      const norm = normalizeCommentaryOutcome(del);
      authoredRuns += norm.totalDeliveryRuns;
      if (norm.outcome === 'wicket') authoredWickets += 1;
      if (norm.isLegalDelivery) authoredLegal += 1;
      if (norm.runsOffBat === 4) authoredFours += 1;
      if (norm.runsOffBat === 6) authoredSixes += 1;
      if (norm.outcome === 'wide') authoredWides += norm.extras;
      if (norm.outcome === 'no-ball') authoredNoBalls += norm.extras;
      if (norm.outcome === 'leg-bye') authoredLegByes += norm.extras;
    });
  });

  const missingOverLegalCounts = new Map<number, number>();
  let remLegalBudget = Math.max(0, totalLegalBalls - authoredLegal);
  for (let o = 1; o <= totalOversCount; o += 1) {
    if (authoredByOver.has(o)) continue;
    const isFinal = o === totalOversCount;
    const desired = isFinal
      ? Math.min(remLegalBudget, totalLegalBalls % 6 === 0 ? 6 : totalLegalBalls % 6)
      : Math.min(remLegalBudget, 6);
    missingOverLegalCounts.set(o, desired);
    remLegalBudget -= desired;
  }
  if (remLegalBudget > 0) {
    for (let o = 1; o <= totalOversCount && remLegalBudget > 0; o += 1) {
      const cur = missingOverLegalCounts.get(o);
      if (cur !== undefined && cur < 6) {
        const add = Math.min(6 - cur, remLegalBudget);
        missingOverLegalCounts.set(o, cur + add);
        remLegalBudget -= add;
      }
    }
  }

  const legalSlotOvers: number[] = [];
  for (let o = 1; o <= totalOversCount; o += 1) {
    const cnt = missingOverLegalCounts.get(o) ?? 0;
    for (let k = 0; k < cnt; k += 1) {
      legalSlotOvers.push(o);
    }
  }

  const totalMissingLegal = legalSlotOvers.length;
  const maxWicketsCapped = Math.min(10, Math.max(0, innings.wickets - authoredWickets));
  const remWickets = Math.min(totalMissingLegal, maxWicketsCapped);

  const rawWides = Math.max(0, innings.extras.wides - authoredWides);
  const rawNoBalls = Math.max(0, innings.extras.noBalls - authoredNoBalls);
  const rawLegByes = Math.max(
    0,
    innings.extras.legByes + innings.extras.byes - authoredLegByes,
  );

  let remRunsBudget = Math.max(0, innings.runs - authoredRuns);
  const remWides = Math.min(rawWides, remRunsBudget);
  remRunsBudget -= remWides;
  const remNoBalls = Math.min(rawNoBalls, remRunsBudget);
  remRunsBudget -= remNoBalls;

  const nonWicketLegalCount = Math.max(0, totalMissingLegal - remWickets);
  const remLegByes = Math.min(rawLegByes, nonWicketLegalCount, remRunsBudget);
  remRunsBudget -= remLegByes;

  const totalCardFours = innings.batters.reduce((sum, b) => sum + b.fours, 0);
  const totalCardSixes = innings.batters.reduce((sum, b) => sum + b.sixes, 0);

  const scoringSlotsCount = Math.max(0, nonWicketLegalCount - remLegByes);
  const remSixes = Math.min(
    Math.max(0, totalCardSixes - authoredSixes),
    scoringSlotsCount,
    Math.floor(remRunsBudget / 6),
  );
  remRunsBudget -= remSixes * 6;

  const remFours = Math.min(
    Math.max(0, totalCardFours - authoredFours),
    scoringSlotsCount - remSixes,
    Math.floor(remRunsBudget / 4),
  );
  remRunsBudget -= remFours * 4;

  let remLeftSlots = Math.max(0, scoringSlotsCount - remSixes - remFours);
  let extraSixes = 0;
  let extraFours = 0;
  while (remLeftSlots > 0 && remRunsBudget > remLeftSlots * 3) {
    if (remRunsBudget >= 6) {
      extraSixes += 1;
      remRunsBudget -= 6;
      remLeftSlots -= 1;
    } else if (remRunsBudget >= 4) {
      extraFours += 1;
      remRunsBudget -= 4;
      remLeftSlots -= 1;
    } else {
      break;
    }
  }

  let threes = 0;
  let twos = 0;
  let ones = 0;
  if (remLeftSlots > 0 && remRunsBudget > 0) {
    if (match.format === 'TEST') {
      threes = Math.min(remLeftSlots, Math.floor(remRunsBudget / 16));
    } else {
      threes = Math.min(remLeftSlots, Math.floor(remRunsBudget / 28));
    }
    let leftR = remRunsBudget - threes * 3;
    let leftS = remLeftSlots - threes;

    while (leftR > leftS * 2 && leftS > 0) {
      threes += 1;
      leftR -= 3;
      leftS -= 1;
    }

    twos = Math.min(leftS, Math.floor(leftR * 0.16));
    leftR -= twos * 2;
    leftS -= twos;

    while (leftR > leftS && leftS > 0 && leftR >= 2) {
      twos += 1;
      leftR -= 2;
      leftS -= 1;
    }

    ones = Math.min(leftS, Math.max(0, leftR));
  }

  const legalOutcomes: PlaybackOutcome[] = Array(totalMissingLegal).fill('dot');
  const assignedIndices = new Set<number>();

  let wktsPlaced = 0;
  if (remWickets > 0 && innings.fallOfWickets.length > 0) {
    for (const fow of innings.fallOfWickets) {
      if (wktsPlaced >= remWickets) break;
      const parsed = parseBallNumber(fow.over);
      const targetOver = Math.min(totalOversCount, Math.max(1, parsed.over + 1));
      const candidateIdx = legalSlotOvers.findIndex(
        (ov, idx) => ov === targetOver && !assignedIndices.has(idx),
      );
      if (candidateIdx >= 0) {
        legalOutcomes[candidateIdx] = 'wicket';
        assignedIndices.add(candidateIdx);
        wktsPlaced += 1;
      }
    }
  }
  if (wktsPlaced < remWickets) {
    const fallbackWktPool = legalSlotOvers
      .map((_, idx) => idx)
      .filter((idx) => !assignedIndices.has(idx));
    const picks = distributeEvenIndices(fallbackWktPool.length, remWickets - wktsPlaced, h + 3);
    picks.forEach((pIdx) => {
      const slotIdx = fallbackWktPool[pIdx];
      if (slotIdx !== undefined) {
        legalOutcomes[slotIdx] = 'wicket';
        assignedIndices.add(slotIdx);
      }
    });
  }

  const fillSlots = (outcome: PlaybackOutcome, count: number, offset: number) => {
    if (count <= 0) return;
    const free = legalSlotOvers
      .map((_, idx) => idx)
      .filter((idx) => !assignedIndices.has(idx));
    const picked = distributeEvenIndices(free.length, Math.min(count, free.length), offset);
    picked.forEach((pIdx) => {
      const slotIdx = free[pIdx];
      legalOutcomes[slotIdx] = outcome;
      assignedIndices.add(slotIdx);
    });
  };

  fillSlots('leg-bye', remLegByes, h + 11);
  fillSlots('6', remSixes + extraSixes, h + 17);
  fillSlots('4', remFours + extraFours, h + 23);
  fillSlots('3', threes, h + 31);
  fillSlots('2', twos, h + 41);
  fillSlots('1', ones, h + 53);

  const extraSlotsByOver = new Map<number, ScheduledSlot[]>();
  const missingOversList = Array.from(missingOverLegalCounts.keys());
  if (missingOversList.length > 0) {
    for (let w = 0; w < remWides; w += 1) {
      const targetOv = missingOversList[(w * 7 + (h % missingOversList.length)) % missingOversList.length];
      const arr = extraSlotsByOver.get(targetOv) ?? [];
      arr.push({
        overNumber: targetOv,
        outcome: 'wide',
        runsOffBat: 0,
        extras: 1,
        extrasType: 'wide',
        isLegalDelivery: false,
      });
      extraSlotsByOver.set(targetOv, arr);
    }
    for (let nb = 0; nb < remNoBalls; nb += 1) {
      const targetOv = missingOversList[(nb * 5 + 1 + (h % missingOversList.length)) % missingOversList.length];
      const arr = extraSlotsByOver.get(targetOv) ?? [];
      arr.push({
        overNumber: targetOv,
        outcome: 'no-ball',
        runsOffBat: 0,
        extras: 1,
        extrasType: 'no-ball',
        isLegalDelivery: false,
      });
      extraSlotsByOver.set(targetOv, arr);
    }
  }

  const syntheticSlotsByOver = new Map<number, ScheduledSlot[]>();
  legalSlotOvers.forEach((ovNum, slotIdx) => {
    const outcome = legalOutcomes[slotIdx];
    const runsOffBat =
      outcome === '6'
        ? 6
        : outcome === '4'
          ? 4
          : outcome === '3'
            ? 3
            : outcome === '2'
              ? 2
              : outcome === '1'
                ? 1
                : 0;
    const extras = outcome === 'leg-bye' ? 1 : 0;
    const extrasType = outcome === 'leg-bye' ? ('leg-bye' as const) : undefined;
    const list = syntheticSlotsByOver.get(ovNum) ?? [];
    list.push({
      overNumber: ovNum,
      outcome,
      runsOffBat,
      extras,
      extrasType,
      isLegalDelivery: true,
    });
    syntheticSlotsByOver.set(ovNum, list);
  });

  extraSlotsByOver.forEach((extrasList, ovNum) => {
    const existing = syntheticSlotsByOver.get(ovNum) ?? [];
    extrasList.forEach((ex, idx) => {
      const insertAt = Math.min(existing.length, ((h + idx * 2) % Math.max(1, existing.length)) + 1);
      existing.splice(insertAt, 0, ex);
    });
    syntheticSlotsByOver.set(ovNum, existing);
  });

  const battersPool = innings.batters;
  const openerOne = battersPool[0] ?? {
    id: `${innings.id}-b0`,
    battingPosition: 1,
    name: 'Opener 1',
    playerRole: 'Opener',
    battingHand: 'RHB' as BattingHand,
    dismissal: 'not out',
    isOut: false,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: '0.0',
  };
  const openerTwo = battersPool[1] ?? {
    id: `${innings.id}-b1`,
    battingPosition: 2,
    name: 'Opener 2',
    playerRole: 'Opener',
    battingHand: 'LHB' as BattingHand,
    dismissal: 'not out',
    isOut: false,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: '0.0',
  };

  let nextBatterIdx = 2;
  const bowlersList = innings.bowlers;
  const fallbackBowler: BowlerSpell = {
    id: `${innings.id}-bw0`,
    name: 'Opening Bowler',
    overs: innings.overs,
    maidens: 0,
    runs: innings.runs,
    wickets: innings.wickets,
    economy: innings.runRate,
  };

  const makeInitialBatterState = (b: BatterInnings): SnapshotBatterState => ({
    name: b.name,
    hand: b.battingHand,
    runs: null,
    balls: null,
    fours: null,
    sixes: null,
    windowRuns: 0,
    windowBalls: 0,
    tallyStatus: 'synthetic-showcase',
    isOut: false,
  });

  const makeInitialBowlerState = (name: string): SnapshotBowlerState => ({
    name,
    overs: null,
    legalBalls: null,
    runs: null,
    wickets: null,
    windowOvers: '0.0',
    windowLegalBalls: 0,
    windowRuns: 0,
    windowWickets: 0,
    tallyStatus: 'synthetic-showcase',
  });

  const bowlerStateRegistry = new Map<string, SnapshotBowlerState>();
  const target =
    innings.inningsNumber === 2 && match.target !== undefined
      ? match.target
      : undefined;

  const isHybrid = authoredByOver.size > 0 && missingOverLegalCounts.size > 0;
  const sourceKind = isHybrid ? 'hybrid-replay' : 'synthetic-showcase';
  const badgeLabel = isHybrid
    ? 'HYBRID REPLAY · AUTHORED + SYNTHETIC DELIVERIES'
    : 'DEMO SHOWCASE – SYNTHETIC DELIVERIES';

  const limitations = [
    isHybrid
      ? `HYBRID REPLAY · AUTHORED + SYNTHETIC DELIVERIES: Preserves ${authoredByOver.size} authored over(s) while filling missing overs across the ${innings.overs}-over innings.`
      : `DEMO SHOWCASE – SYNTHETIC DELIVERIES: Full ${totalOversCount}-over sequence reconstructed deterministically from innings scorecard (${innings.runs}/${innings.wickets} in ${innings.overs} ov).`,
    'SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA: Generated deliveries & visual trajectories do not reproduce actual historical ball-by-ball footage.',
    ...warnings,
  ];

  const baselineBowlerName =
    authoredByOver.get(1)?.bowlerName ?? bowlersList[0]?.name ?? fallbackBowler.name;

  const baselineSnapshot: DeliveryScoreboardSnapshot = {
    snapshotIndex: -1,
    inningsId: innings.id,
    battingTeamId: innings.battingTeamId,
    bowlingTeamId: innings.bowlingTeamId,
    teamRuns: 0,
    teamWickets: 0,
    overs: '0.0',
    legalBallsElapsed: 0,
    currentRunRate: '0.00',
    target,
    targetRemaining: target ?? null,
    requiredRunRate:
      target !== undefined
        ? computeRequiredRunRate(target, 0, 0, match.format).requiredRunRate
        : null,
    striker: makeInitialBatterState(openerOne),
    nonStriker: makeInitialBatterState(openerTwo),
    bowler: makeInitialBowlerState(baselineBowlerName),
    recentDeliveries: [],
    verificationStatus: 'synthetic-showcase',
    notes: limitations,
  };
  if (baselineSnapshot.bowler) {
    bowlerStateRegistry.set(baselineBowlerName, baselineSnapshot.bowler);
  }

  const deliveries: DemoDeliveryEvent[] = [];
  const snapshotsAfterDelivery: DeliveryScoreboardSnapshot[] = [];
  let runningSnapshot = baselineSnapshot;
  let lastBowlerName = '';
  let runningIdx = 0;

  for (let ovNum = 1; ovNum <= totalOversCount; ovNum += 1) {
    const authoredGroup = authoredByOver.get(ovNum);
    if (authoredGroup) {
      lastBowlerName = authoredGroup.bowlerName;
      authoredGroup.deliveries.forEach((del, dIdx) => {
        const norm = normalizeCommentaryOutcome(del);
        const curStriker = runningSnapshot.striker;
        const curNonStriker = runningSnapshot.nonStriker;
        const batterHand =
          findBatterInfo(innings, del.batter)?.battingHand ??
          curStriker?.hand ??
          'RHB';
        const nonStrikerName =
          curNonStriker && curNonStriker.name !== del.batter
            ? curNonStriker.name
            : curStriker && curStriker.name !== del.batter
              ? curStriker.name
              : openerTwo.name;
        const nonStrikerHand =
          findBatterInfo(innings, nonStrikerName)?.battingHand ?? 'RHB';
        const bowlerStyle = findSquadStyle(
          centreData,
          innings.bowlingTeamId,
          del.bowler,
        );
        const ballParsed = parseBallNumber(del.ballNumber);
        const seed = `${seedBase}:auth:${del.id}:${del.ballNumber}`;

        const event: DemoDeliveryEvent = {
          index: runningIdx,
          id: `${innings.id}-h-${del.id}`,
          inningsId: innings.id,
          inningsLabel: innings.label,
          overNumber: ovNum,
          ballNumber: del.ballNumber,
          legalBallInOver: ballParsed.ball,
          isLegalDelivery: norm.isLegalDelivery,
          strikerName: del.batter,
          strikerHand: batterHand,
          nonStrikerName,
          nonStrikerHand,
          bowlerName: del.bowler,
          bowlerStyle,
          battingTeamId: innings.battingTeamId,
          bowlingTeamId: innings.bowlingTeamId,
          runsOffBat: norm.runsOffBat,
          extras: norm.extras,
          extrasType: norm.extrasType,
          totalDeliveryRuns: norm.totalDeliveryRuns,
          outcome: norm.outcome,
          dismissalType: del.dismissalType,
          dismissedBatterName:
            norm.outcome === 'wicket' ? del.batter : undefined,
          commentaryText: del.text,
          trajectory: deriveVisualTrajectoryParams({
            seed,
            outcome: norm.outcome,
            runsOffBat: norm.runsOffBat,
            batterHand,
            bowlerStyle,
            commentaryText: del.text,
          }),
          sourceType: 'authored',
          isAuthoredDelivery: true,
          isDemoSimulation: true,
        };

        let incomingState: SnapshotBatterState | null = null;
        if (norm.outcome === 'wicket' && nextBatterIdx < battersPool.length) {
          incomingState = makeInitialBatterState(battersPool[nextBatterIdx]);
          nextBatterIdx += 1;
        }

        const nextBowlerState =
          del.bowler !== runningSnapshot.bowler?.name
            ? bowlerStateRegistry.get(del.bowler) ?? makeInitialBowlerState(del.bowler)
            : null;

        const notation = deriveCanonicalDeliveryNotation(
          runningSnapshot.legalBallsElapsed,
          event,
        );
        const eventWithCanonical: DemoDeliveryEvent = {
          ...event,
          canonicalBallNumber: notation.canonicalBallLabel,
          overInProgressNumber: notation.overInProgressNumber,
        };

        const isLastInOver = dIdx === authoredGroup.deliveries.length - 1;
        const nextSnap = applyDeliveryToSnapshot(runningSnapshot, eventWithCanonical, {
          incomingBatter: incomingState,
          nextBowlerState,
          endOfOverOverride: isLastInOver && ovNum < totalOversCount,
        });
        const exactRrr = computeRequiredRunRate(
          target,
          nextSnap.teamRuns,
          nextSnap.legalBallsElapsed,
          match.format,
        );
        const finalized: DeliveryScoreboardSnapshot = {
          ...nextSnap,
          targetRemaining: exactRrr.targetRemaining,
          requiredRunRate: exactRrr.requiredRunRate,
        };
        if (finalized.bowler) {
          bowlerStateRegistry.set(finalized.bowler.name, finalized.bowler);
        }
        deliveries.push(eventWithCanonical);
        snapshotsAfterDelivery.push(finalized);
        runningSnapshot = finalized;
        runningIdx += 1;
      });
      continue;
    }

    const overSlots = syntheticSlotsByOver.get(ovNum) ?? [];
    if (overSlots.length === 0) continue;

    let bwCandidate =
      bowlersList.length > 0
        ? bowlersList[(ovNum - 1) % bowlersList.length]
        : fallbackBowler;
    if (bowlersList.length > 1 && bwCandidate.name === lastBowlerName) {
      bwCandidate = bowlersList[ovNum % bowlersList.length];
    }
    lastBowlerName = bwCandidate.name;
    const bowlerStyle = findSquadStyle(
      centreData,
      innings.bowlingTeamId,
      bwCandidate.name,
    );

    let legalInThisOver = 0;
    overSlots.forEach((slot, sIdx) => {
      if (slot.isLegalDelivery) legalInThisOver += 1;
      const curStriker = runningSnapshot.striker ?? makeInitialBatterState(openerOne);
      const curNonStriker = runningSnapshot.nonStriker ?? makeInitialBatterState(openerTwo);
      const legalLabelNum = Math.min(6, Math.max(1, legalInThisOver));
      const ballNumber = `${ovNum}.${legalLabelNum}`;

      const syntheticTexts: Record<PlaybackOutcome, string> = {
        dot: `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] Tight channel from ${bwCandidate.name}; ${curStriker.name} blocks back.`,
        '1': `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] ${curStriker.name} works a single into space off ${bwCandidate.name}.`,
        '2': `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] Placed neatly into the outfield gap by ${curStriker.name} for two.`,
        '3': `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] Driven through the deep pocket; ${curStriker.name} and ${curNonStriker.name} run three.`,
        '4': `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] FOUR! ${curStriker.name} pierces the ring cleanly to the boundary.`,
        '6': `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] SIX! ${curStriker.name} dispatches ${bwCandidate.name} cleanly over the rope.`,
        wicket: `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] WICKET! ${bwCandidate.name} breaks through as ${curStriker.name} is dismissed.`,
        wide: `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] Wide down the side; extra run conceded without advancing legal ball count.`,
        'no-ball': `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] Overstepping no-ball called; penalty run awarded with extra ball to bowl.`,
        'leg-bye': `[SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA] Deflected off the pad fine for a single leg-bye.`,
      };

      const seed = `${seedBase}:syn:${ovNum}:${sIdx}:${slot.outcome}`;
      const dismissalType =
        slot.outcome === 'wicket' ? 'Dismissed (Synthetic Simulation)' : undefined;

      const eventBase: DemoDeliveryEvent = {
        index: runningIdx,
        id: `${innings.id}-syn-${ovNum}-${sIdx + 1}`,
        inningsId: innings.id,
        inningsLabel: innings.label,
        overNumber: ovNum,
        ballNumber,
        legalBallInOver: legalLabelNum,
        isLegalDelivery: slot.isLegalDelivery,
        strikerName: curStriker.name,
        strikerHand: curStriker.hand,
        nonStrikerName: curNonStriker.name,
        nonStrikerHand: curNonStriker.hand,
        bowlerName: bwCandidate.name,
        bowlerStyle,
        battingTeamId: innings.battingTeamId,
        bowlingTeamId: innings.bowlingTeamId,
        runsOffBat: slot.runsOffBat,
        extras: slot.extras,
        extrasType: slot.extrasType,
        totalDeliveryRuns: slot.runsOffBat + slot.extras,
        outcome: slot.outcome,
        dismissalType,
        dismissedBatterName:
          slot.outcome === 'wicket' ? curStriker.name : undefined,
        commentaryText: syntheticTexts[slot.outcome],
        trajectory: deriveVisualTrajectoryParams({
          seed,
          outcome: slot.outcome,
          runsOffBat: slot.runsOffBat,
          batterHand: curStriker.hand,
          bowlerStyle,
          commentaryText: syntheticTexts[slot.outcome],
        }),
        sourceType: 'synthetic-generated',
        isAuthoredDelivery: false,
        isDemoSimulation: true,
      };
      const synNotation = deriveCanonicalDeliveryNotation(
        runningSnapshot.legalBallsElapsed,
        eventBase,
      );
      const event: DemoDeliveryEvent = {
        ...eventBase,
        canonicalBallNumber: synNotation.canonicalBallLabel,
        overInProgressNumber: synNotation.overInProgressNumber,
      };

      let incomingState: SnapshotBatterState | null = null;
      if (slot.outcome === 'wicket' && nextBatterIdx < battersPool.length) {
        incomingState = makeInitialBatterState(battersPool[nextBatterIdx]);
        nextBatterIdx += 1;
      }

      const nextBowlerState =
        bwCandidate.name !== runningSnapshot.bowler?.name
          ? bowlerStateRegistry.get(bwCandidate.name) ?? makeInitialBowlerState(bwCandidate.name)
          : null;

      const isLastInSyntheticOver = sIdx === overSlots.length - 1;
      const nextSnap = applyDeliveryToSnapshot(runningSnapshot, event, {
        incomingBatter: incomingState,
        nextBowlerState,
        endOfOverOverride: isLastInSyntheticOver && ovNum < totalOversCount,
      });
      const exactRrr = computeRequiredRunRate(
        target,
        nextSnap.teamRuns,
        nextSnap.legalBallsElapsed,
        match.format,
      );
      const finalized: DeliveryScoreboardSnapshot = {
        ...nextSnap,
        targetRemaining: exactRrr.targetRemaining,
        requiredRunRate: exactRrr.requiredRunRate,
      };
      if (finalized.bowler) {
        bowlerStateRegistry.set(finalized.bowler.name, finalized.bowler);
      }

      deliveries.push(event);
      snapshotsAfterDelivery.push(finalized);
      runningSnapshot = finalized;
      runningIdx += 1;
    });
  }

  const authoredCount = deliveries.filter((d) => d.sourceType === 'authored').length;
  const syntheticCount = deliveries.length - authoredCount;
  const endSnap = snapshotsAfterDelivery[snapshotsAfterDelivery.length - 1];

  const exactTeamMatch =
    endSnap &&
    endSnap.teamRuns === innings.runs &&
    endSnap.teamWickets === innings.wickets &&
    endSnap.overs === innings.overs;

  const reconciliationStatus: ReplayReconciliationStatus = !exactTeamMatch
    ? 'synthetic-fallback'
    : warnings.length > 0
      ? 'partial-reconciled'
      : 'reconciled';

  if (!exactTeamMatch && endSnap) {
    limitations.push(
      `Reconstructed sequence totals (${endSnap.teamRuns}/${endSnap.teamWickets} in ${endSnap.overs} ov) differ from innings header (${innings.runs}/${innings.wickets} in ${innings.overs} ov) due to source scorecard constraints.`,
    );
  }

  return {
    matchId: match.id,
    inningsId: innings.id,
    sourceKind,
    badgeLabel,
    isPartialOverWindow: false,
    windowDescription: isHybrid
      ? `Hybrid Full Innings · ${innings.label} (${totalOversCount} Overs)`
      : `Full Innings Synthetic Showcase · ${innings.label} (${totalOversCount} Overs)`,
    limitations,
    dataQualityWarnings: warnings,
    reconciliationStatus,
    authoredDeliveryCount: authoredCount,
    syntheticDeliveryCount: syntheticCount,
    deliveries,
    baselineSnapshot,
    snapshotsAfterDelivery,
    isDemoSimulation: true,
  };
}

function buildUpcomingPreviewReplay(
  match: Match,
  teamsById: Record<string, Team>,
): DemoReplaySequence {
  const home = teamsById[match.homeTeamId]?.shortName ?? match.homeTeamId.toUpperCase();
  const away = teamsById[match.awayTeamId]?.shortName ?? match.awayTeamId.toUpperCase();
  const notes = [
    `${home} vs ${away} is scheduled (${match.displayDate} · ${match.displayTime}). No deliveries have been bowled yet.`,
  ];

  const baselineSnapshot: DeliveryScoreboardSnapshot = {
    snapshotIndex: -1,
    inningsId: null,
    battingTeamId: match.homeTeamId,
    bowlingTeamId: match.awayTeamId,
    teamRuns: null,
    teamWickets: null,
    overs: null,
    legalBallsElapsed: 0,
    currentRunRate: null,
    target: match.target,
    targetRemaining: null,
    requiredRunRate: null,
    striker: null,
    nonStriker: null,
    bowler: null,
    recentDeliveries: [],
    verificationStatus: 'preview',
    notes,
  };

  return {
    matchId: match.id,
    inningsId: null,
    sourceKind: 'upcoming-preview',
    badgeLabel: 'PRE-MATCH PREVIEW',
    isPartialOverWindow: false,
    windowDescription: `Pre-Match Preview · ${home} vs ${away}`,
    limitations: notes,
    dataQualityWarnings: [],
    reconciliationStatus: 'preview',
    authoredDeliveryCount: 0,
    syntheticDeliveryCount: 0,
    deliveries: [],
    baselineSnapshot,
    snapshotsAfterDelivery: [],
    isDemoSimulation: true,
  };
}

/**
 * Builds a deterministic ball-by-ball replay sequence with precomputed scoreboard snapshots.
 * - Live in-progress innings preserve authored commentary windows without fabricating future balls.
 * - Completed innings build full-innings hybrid sequences preserving authored overs and synthesizing gaps.
 * - Upcoming fixtures retain the zero-delivery pre-match preview.
 */
export function buildDemoReplaySequence(
  match: Match,
  centreData: MatchCentreData | undefined,
  teamsById: Record<string, Team>,
  options: BuildDemoReplayOptions = {},
): DemoReplaySequence {
  if (match.status === 'upcoming' || !centreData || centreData.inningsDetails.length === 0) {
    return buildUpcomingPreviewReplay(match, teamsById);
  }

  const inningsList = centreData.inningsDetails;
  const preferredInnings = options.inningsId
    ? inningsList.find((i) => i.id === options.inningsId)
    : inningsList.find((i) => i.isBatting) ?? inningsList[inningsList.length - 1];

  const targetInnings = preferredInnings ?? inningsList[0];

  const allOverGroups = centreData.overCommentary.filter(
    (g) => g.inningsId === targetInnings.id && g.deliveries.length > 0,
  );
  const authenticAuthoredGroups = allOverGroups.filter(
    (g) => !g.summary.startsWith('Sample closing over from'),
  );
  const authenticCount = authenticAuthoredGroups.reduce(
    (sum, g) => sum + g.deliveries.length,
    0,
  );

  // For live matches with authored commentary on the active/recorded window, preserve authored window honestly
  if (match.status === 'live' && authenticCount > 0) {
    return buildAuthoredLiveReplay(
      match,
      centreData,
      targetInnings,
      authenticAuthoredGroups,
    );
  }

  return buildFullInningsHybridReplay(
    match,
    centreData,
    targetInnings,
    authenticAuthoredGroups,
  );
}

/**
 * Resolves the exact scoreboard snapshot for a given delivery index and playback phase.
 * Before impact (`idle` or `bowling`), shows the pre-delivery state so Replay rewinds scores truthfully.
 */
export function getSnapshotAtPosition(
  sequence: DemoReplaySequence,
  deliveryIndex: number,
  phase: PlaybackPhase,
): DeliveryScoreboardSnapshot {
  if (sequence.deliveries.length === 0 || deliveryIndex < 0) {
    return sequence.baselineSnapshot;
  }

  const clampedIndex = Math.min(
    sequence.deliveries.length - 1,
    Math.max(0, deliveryIndex),
  );

  if (phase === 'idle' || phase === 'bowling') {
    return clampedIndex === 0
      ? sequence.baselineSnapshot
      : sequence.snapshotsAfterDelivery[clampedIndex - 1];
  }

  return sequence.snapshotsAfterDelivery[clampedIndex];
}

/**
 * Returns the clamped next or previous delivery index inside a replay sequence.
 */
export function stepDeliveryIndex(
  sequence: DemoReplaySequence,
  currentIndex: number,
  delta: number,
): number {
  if (sequence.deliveries.length === 0) return -1;
  return Math.max(
    0,
    Math.min(sequence.deliveries.length - 1, currentIndex + delta),
  );
}

/**
 * Groups an existing DemoReplaySequence into chronological over buckets without altering
 * or fabricating any deliveries. Accounts cleanly for wides, no-balls, and partial overs.
 */
export function buildReplayOverGroups(
  sequence: DemoReplaySequence,
  centreData?: MatchCentreData,
): ReplayOverGroup[] {
  if (sequence.deliveries.length === 0) return [];

  const groups: ReplayOverGroup[] = [];
  const commentaryLookup = new Map<number, OverCommentaryGroup>();

  if (
    centreData &&
    sequence.inningsId &&
    (sequence.sourceKind === 'authored-partial-window' || sequence.sourceKind === 'hybrid-replay')
  ) {
    centreData.overCommentary
      .filter(
        (g) =>
          g.inningsId === sequence.inningsId &&
          !g.summary.startsWith('Sample closing over from'),
      )
      .forEach((g) => commentaryLookup.set(g.overNumber, g));
  }

  let current: DemoDeliveryEvent[] = [];
  let startIdx = 0;

  const flushGroup = (endIdx: number) => {
    if (current.length === 0) return;
    const first = current[0];
    const legalCount = current.filter((d) => d.isLegalDelivery).length;
    const hasWide = current.some((d) => d.outcome === 'wide');
    const hasNoBall = current.some((d) => d.outcome === 'no-ball');
    const runsInOver = current.reduce((sum, d) => sum + d.totalDeliveryRuns, 0);
    const wicketsInOver = current.filter((d) => d.outcome === 'wicket').length;
    const authoredCount = current.filter((d) => d.sourceType === 'authored').length;
    const syntheticCount = current.length - authoredCount;
    const overSource: OverSourceComposition =
      authoredCount > 0 && syntheticCount > 0
        ? 'mixed'
        : authoredCount > 0
          ? 'authored'
          : 'synthetic';
    const authored = commentaryLookup.get(first.overNumber);

    groups.push({
      overNumber: first.overNumber,
      inningsId: first.inningsId,
      bowlerName: authored?.bowlerName ?? first.bowlerName,
      startIndex: startIdx,
      endIndex: endIdx,
      deliveries: current,
      totalCount: current.length,
      legalCount,
      hasWide,
      hasNoBall,
      isPartialOver: legalCount < 6,
      runsInOver,
      wicketsInOver,
      overSource,
      authoredCount,
      syntheticCount,
      summary: authored?.summary,
    });
  };

  sequence.deliveries.forEach((del, idx) => {
    if (current.length > 0 && current[0].overNumber !== del.overNumber) {
      flushGroup(idx - 1);
      current = [];
      startIdx = idx;
    }
    current.push(del);
  });

  flushGroup(sequence.deliveries.length - 1);

  return groups;
}
