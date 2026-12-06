import type {
  BatterInnings,
  BowlerSpell,
  FallOfWicket,
  InningsDetail,
  Match,
  MatchCentreData,
  MatchFormat,
  MatchIntelligenceInsight,
  MatchStatus,
  OverCommentaryGroup,
  OverRunPoint,
  Partnership,
  Team,
} from '../types/cricket';
import { defaultMatchExplanationProvider } from './matchIntelligence';

export type WorthItDatasetSource =
  | 'authored-sample'
  | 'synthetic-summary'
  | 'match-summary-only';

export type WorthItIndexKind =
  | 'live-excitement'
  | 'pre-match-anticipation'
  | 'completed-replay';

export type WorthItScoreLabel =
  | 'Calm'
  | 'Engaging'
  | 'High Drama'
  | 'Must Watch';

export type WorthItTensionLevel =
  | 'Calm'
  | 'Building'
  | 'High Tension'
  | 'Knife-Edge';

export type WorthItAlertSeverity = 'high' | 'medium' | 'info';

export type WorthItDataIssueCategory =
  | 'summary-scorecard-conflict'
  | 'internal-arithmetic-inconsistency'
  | 'incomplete-data';

export interface WorthItDataIssue {
  category: WorthItDataIssueCategory;
  message: string;
}

export interface WorthItScoreComponent {
  key: string;
  label: string;
  score: number;
  maxScore: number;
  detail: string;
}

export interface WorthItScoreBreakdown {
  totalScore: number;
  components: WorthItScoreComponent[];
}

export interface WorthItTension {
  level: WorthItTensionLevel;
  summary: string;
  keyFactors: string[];
}

export interface WorthItMomentum {
  leaderTeamId: string | null;
  leaderName: string;
  advantageLabel: string;
  recentRunRateDelta: number | null;
  summary: string;
}

export interface WorthItKeyMoment {
  id: string;
  title: string;
  detail: string;
  category:
    | 'chase'
    | 'wicket-cluster'
    | 'partnership'
    | 'commentary'
    | 'new-ball'
    | 'result'
    | 'pre-match';
}

export interface WorthItAlert {
  id: string;
  severity: WorthItAlertSeverity;
  title: string;
  detail: string;
  triggerMetric: string;
}

export interface WorthItDataBasis {
  datasetSource: WorthItDatasetSource;
  isSimulatedData: boolean;
  hasSummaryScorecardConflict: boolean;
  hasInternalArithmeticInconsistency: boolean;
  hasIncompleteData: boolean;
  issues: WorthItDataIssue[];
  limitations: string[];
}

export interface WorthItMatchAnalysis {
  matchId: string;
  format: MatchFormat;
  status: MatchStatus;
  indexKind: WorthItIndexKind;
  excitementScore: number;
  scoreLabel: WorthItScoreLabel;
  breakdown: WorthItScoreBreakdown;
  tension: WorthItTension;
  momentum: WorthItMomentum;
  keyMoments: WorthItKeyMoment[];
  alerts: WorthItAlert[];
  dataBasis: WorthItDataBasis;
}

export interface WorthItScoringConfig {
  odiExpectedStrikeRate: number;
  t20ExpectedStrikeRate: number;
  testExpectedStrikeRate: number;
}

export const DEFAULT_WORTH_IT_CONFIG: WorthItScoringConfig = {
  odiExpectedStrikeRate: 88,
  t20ExpectedStrikeRate: 132,
  testExpectedStrikeRate: 52,
};

interface NormalizedInningsSnapshot {
  id: string;
  inningsNumber: number;
  label: string;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  isBatting: boolean;
  declared: boolean;
  batters: BatterInnings[];
  bowlers: BowlerSpell[];
  fallOfWickets: FallOfWicket[];
  partnerships: Partnership[];
}

interface VerifiedMomentumSample {
  recentRunRate: number | null;
  recentRunRateDelta: number | null;
  sourceNote: string;
  usedCompleteOverSeries: boolean;
  usedCommentaryFallback: boolean;
}

const LIMITED_OVERS_CAPS: Partial<Record<MatchFormat, number>> = {
  T20: 20,
  T20I: 20,
  ODI: 50,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(clamp(value, min, max));
}

function makeComponent(
  key: string,
  label: string,
  rawScore: number,
  maxScore: number,
  detail: string,
): WorthItScoreComponent {
  return {
    key,
    label,
    score: clampInt(rawScore, 0, maxScore),
    maxScore,
    detail,
  };
}

function parseLegalBallsFromOvers(overs: string | undefined): number | null {
  if (!overs) return null;
  const trimmed = overs.trim();
  const match = /^(\d+)(?:\.([0-5]))?$/.exec(trimmed);
  if (!match) return null;
  const completedOvers = Number(match[1]);
  const ballsInOver = match[2] ? Number(match[2]) : 0;
  return completedOvers * 6 + ballsInOver;
}

function getStartedOversCount(overs: string | undefined): number | null {
  const balls = parseLegalBallsFromOvers(overs);
  if (balls === null) return null;
  return Math.floor(balls / 6) + (balls % 6 > 0 ? 1 : 0);
}

function parseOversDecimalStrict(overs: string | undefined): number | null {
  const balls = parseLegalBallsFromOvers(overs);
  return balls === null ? null : balls / 6;
}

function resolveTeamName(
  teamId: string,
  teamsById: Record<string, Team>,
): string {
  return teamsById[teamId]?.name ?? teamId.toUpperCase();
}

function resolveTeamShort(
  teamId: string,
  teamsById: Record<string, Team>,
): string {
  return teamsById[teamId]?.shortName ?? teamId.toUpperCase();
}

function detectDatasetSource(
  match: Match,
  centreData: MatchCentreData | null | undefined,
): WorthItDatasetSource {
  if (!centreData) return 'match-summary-only';
  if (centreData.inningsDetails.length === 0) return 'synthetic-summary';

  const hasSyntheticIds = centreData.inningsDetails.some((inn) =>
    inn.batters.some((b) => b.id.startsWith(`${match.id}-inn`)),
  );
  return hasSyntheticIds ? 'synthetic-summary' : 'authored-sample';
}

function inspectDataLimitations(
  match: Match,
  centreData: MatchCentreData | null | undefined,
): {
  hasSummaryScorecardConflict: boolean;
  hasInternalArithmeticInconsistency: boolean;
  hasIncompleteData: boolean;
  issues: WorthItDataIssue[];
  limitations: string[];
} {
  const issues: WorthItDataIssue[] = [];
  const limitations: string[] = [
    'All MATCHMATE scores, scorecards, and alerts are derived from simulated/sample fixture data rather than live real-world feeds.',
  ];

  const recordIssue = (
    category: WorthItDataIssueCategory,
    message: string,
  ) => {
    issues.push({ category, message });
    limitations.push(message);
  };

  if (!centreData) {
    recordIssue(
      'incomplete-data',
      'Detailed MatchCentreData is unavailable for this fixture; evaluation relies on match summary fields only.',
    );
    return {
      hasSummaryScorecardConflict: false,
      hasInternalArithmeticInconsistency: false,
      hasIncompleteData: true,
      issues,
      limitations,
    };
  }

  let hasSummaryScorecardConflict = false;
  let hasInternalArithmeticInconsistency = false;
  let hasIncompleteData = false;

  if (match.innings.length !== centreData.inningsDetails.length) {
    hasSummaryScorecardConflict = true;
    recordIssue(
      'summary-scorecard-conflict',
      `Summary match.innings count (${match.innings.length}) differs from detailed innings count (${centreData.inningsDetails.length}); detailed innings are prioritized.`,
    );
  }

  const shared = Math.min(match.innings.length, centreData.inningsDetails.length);
  for (let i = 0; i < shared; i += 1) {
    const sumInn = match.innings[i];
    const detInn = centreData.inningsDetails[i];
    if (
      sumInn.teamId !== detInn.battingTeamId ||
      sumInn.runs !== detInn.runs ||
      sumInn.wickets !== detInn.wickets ||
      sumInn.overs !== detInn.overs
    ) {
      hasSummaryScorecardConflict = true;
      recordIssue(
        'summary-scorecard-conflict',
        `Innings ${i + 1} summary (${sumInn.teamId.toUpperCase()} ${sumInn.runs}/${sumInn.wickets} in ${sumInn.overs} ov) conflicts with detailed scorecard (${detInn.battingTeamId.toUpperCase()} ${detInn.runs}/${detInn.wickets} in ${detInn.overs} ov).`,
      );
    }
  }

  for (const inn of centreData.inningsDetails) {
    const batterSum =
      inn.batters.reduce((sum, batter) => sum + batter.runs, 0) +
      inn.extras.total;
    if (batterSum !== inn.runs) {
      hasInternalArithmeticInconsistency = true;
      recordIssue(
        'internal-arithmetic-inconsistency',
        `${inn.label}: batter runs plus extras (${batterSum}) differ from innings total (${inn.runs}).`,
      );
    }

    if (inn.partnerships.length > 0) {
      const standSum = inn.partnerships.reduce(
        (sum, stand) => sum + stand.totalRuns,
        0,
      );
      if (standSum !== inn.runs) {
        hasInternalArithmeticInconsistency = true;
        recordIssue(
          'internal-arithmetic-inconsistency',
          `${inn.label}: partnership total (${standSum}) differs from innings total (${inn.runs}).`,
        );
      }
    }

    const overSeries = centreData.overSeriesByInnings[inn.id];
    const startedOvers = getStartedOversCount(inn.overs);
    if (overSeries && startedOvers !== null && overSeries.length !== startedOvers) {
      hasIncompleteData = true;
      recordIssue(
        'incomplete-data',
        `${inn.label}: overSeriesByInnings includes ${overSeries.length} sample overs out of ${inn.overs} overs bowled; incomplete over-series is excluded from recent-over momentum.`,
      );
    }
  }

  if (centreData.overCommentary.length === 0) {
    hasIncompleteData = true;
    recordIssue(
      'incomplete-data',
      'No ball-by-ball commentary overs are available for this fixture.',
    );
  } else {
    hasIncompleteData = true;
    recordIssue(
      'incomplete-data',
      `Ball-by-ball commentary covers ${centreData.overCommentary.length} sample over group(s) only.`,
    );
  }

  return {
    hasSummaryScorecardConflict,
    hasInternalArithmeticInconsistency,
    hasIncompleteData,
    issues,
    limitations,
  };
}

function normalizeInningsSnapshots(
  match: Match,
  centreData: MatchCentreData | null | undefined,
): NormalizedInningsSnapshot[] {
  if (centreData && centreData.inningsDetails.length > 0) {
    return centreData.inningsDetails.map((inn: InningsDetail) => ({
      id: inn.id,
      inningsNumber: inn.inningsNumber,
      label: inn.label,
      battingTeamId: inn.battingTeamId,
      bowlingTeamId: inn.bowlingTeamId,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: Number(inn.runRate) || 0,
      isBatting: Boolean(inn.isBatting),
      declared: Boolean(inn.declared),
      batters: inn.batters,
      bowlers: inn.bowlers,
      fallOfWickets: inn.fallOfWickets,
      partnerships: inn.partnerships,
    }));
  }

  return match.innings.map((inn, idx) => {
    const bowlingTeamId =
      inn.teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
    const ovDec = parseOversDecimalStrict(inn.overs);
    const derivedRr =
      Number(inn.runRate) || (ovDec && ovDec > 0 ? inn.runs / ovDec : 0);

    return {
      id: `${match.id}-summary-inn-${idx + 1}`,
      inningsNumber: idx + 1,
      label: `${inn.teamId.toUpperCase()} Innings ${idx + 1}`,
      battingTeamId: inn.teamId,
      bowlingTeamId,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: Number(derivedRr.toFixed(2)),
      isBatting: Boolean(inn.isBatting),
      declared: Boolean(inn.declared),
      batters: [],
      bowlers: [],
      fallOfWickets: [],
      partnerships: [],
    };
  });
}

function getVerifiedRecentMomentum(
  innings: NormalizedInningsSnapshot | null,
  centreData: MatchCentreData | null | undefined,
): VerifiedMomentumSample {
  if (!innings || !centreData) {
    return {
      recentRunRate: null,
      recentRunRateDelta: null,
      sourceNote: 'No detailed over-by-over or commentary sample available.',
      usedCompleteOverSeries: false,
      usedCommentaryFallback: false,
    };
  }

  const startedOvers = getStartedOversCount(innings.overs);
  const series: OverRunPoint[] | undefined =
    centreData.overSeriesByInnings[innings.id];

  // Only treat overSeriesByInnings as full recent momentum when every started over is present and sequentially indexed.
  if (
    series &&
    startedOvers !== null &&
    startedOvers > 0 &&
    series.length === startedOvers
  ) {
    const hasVerifiedSequentialOvers = series.every(
      (point, idx) => point.over === idx + 1,
    );
    if (hasVerifiedSequentialOvers) {
      const legalBalls = parseLegalBallsFromOvers(innings.overs) ?? 0;
      const tailPoints = series.slice(-3);
      let windowBalls = 0;
      let windowRuns = 0;

      tailPoints.forEach((point, idx) => {
        const isFinalInProgressOver =
          idx === tailPoints.length - 1 && legalBalls % 6 !== 0;
        const ballsInThisOver = isFinalInProgressOver ? legalBalls % 6 : 6;
        windowBalls += ballsInThisOver;
        windowRuns += point.runs;
      });

      if (windowBalls > 0) {
        const recentRunRate = Number(((windowRuns / windowBalls) * 6).toFixed(2));
        return {
          recentRunRate,
          recentRunRateDelta: Number((recentRunRate - innings.runRate).toFixed(2)),
          sourceNote: `Verified complete over series (last ${tailPoints.length} overs: ${windowRuns} runs).`,
          usedCompleteOverSeries: true,
          usedCommentaryFallback: false,
        };
      }
    }
  }

  // Fallback to commentary groups matching the active innings and verified chronological over numbers.
  const matchingCommentary: OverCommentaryGroup[] = centreData.overCommentary
    .filter((group) => group.inningsId === innings.id && group.deliveries.length > 0)
    .sort((a, b) => a.overNumber - b.overNumber);

  if (matchingCommentary.length > 0) {
    const recentGroups = matchingCommentary.slice(-3);
    let totalRuns = 0;
    let legalDeliveries = 0;

    recentGroups.forEach((group) => {
      totalRuns += group.runsInOver;
      const legalInGroup = group.deliveries.filter(
        (d) => d.outcome !== 'WD' && d.outcome !== 'NB',
      ).length;
      legalDeliveries += Math.max(legalInGroup, 1);
    });

    const recentRunRate = Number(((totalRuns / legalDeliveries) * 6).toFixed(2));
    const overList = recentGroups.map((g) => g.overNumber).join(', ');
    return {
      recentRunRate,
      recentRunRateDelta: Number((recentRunRate - innings.runRate).toFixed(2)),
      sourceNote: `Verified sample commentary overs (${overList}): ${totalRuns} runs across ${legalDeliveries} legal balls.`,
      usedCompleteOverSeries: false,
      usedCommentaryFallback: true,
    };
  }

  return {
    recentRunRate: null,
    recentRunRateDelta: null,
    sourceNote:
      'Over-series telemetry is incomplete for this innings; relying on active crease/partnership indicators.',
    usedCompleteOverSeries: false,
    usedCommentaryFallback: false,
  };
}

function getScoreLabel(score: number): WorthItScoreLabel {
  if (score >= 85) return 'Must Watch';
  if (score >= 68) return 'High Drama';
  if (score >= 45) return 'Engaging';
  return 'Calm';
}

function getTensionLevel(score: number, indexKind: WorthItIndexKind): WorthItTensionLevel {
  if (indexKind === 'pre-match-anticipation') {
    if (score >= 82) return 'High Tension';
    if (score >= 58) return 'Building';
    return 'Calm';
  }
  if (score >= 86) return 'Knife-Edge';
  if (score >= 68) return 'High Tension';
  if (score >= 45) return 'Building';
  return 'Calm';
}

function getTightWicketCluster(
  fows: FallOfWicket[],
): { first: FallOfWicket; second: FallOfWicket; gapRuns: number } | null {
  for (let i = fows.length - 2; i >= 0; i -= 1) {
    const gapRuns = fows[i + 1].score - fows[i].score;
    if (gapRuns <= 25) {
      return { first: fows[i], second: fows[i + 1], gapRuns };
    }
  }
  return null;
}

function evaluateLimitedOversLive(
  match: Match,
  activeInnings: NormalizedInningsSnapshot | null,
  allInnings: NormalizedInningsSnapshot[],
  centreData: MatchCentreData | null | undefined,
  teamsById: Record<string, Team>,
  config: WorthItScoringConfig,
): {
  breakdown: WorthItScoreBreakdown;
  momentum: WorthItMomentum;
  keyMoments: WorthItKeyMoment[];
  alerts: WorthItAlert[];
  tensionFactors: string[];
  tensionSummary: string;
} {
  const maxOvers = LIMITED_OVERS_CAPS[match.format] ?? 20;
  const maxBalls = maxOvers * 6;
  const isOdi = match.format === 'ODI';
  const expectedSr = isOdi ? config.odiExpectedStrikeRate : config.t20ExpectedStrikeRate;
  const expectedParRpo = isOdi ? 5.8 : 8.6;

  if (!activeInnings) {
    const fallbackComponents: WorthItScoreComponent[] = [
      makeComponent('chase-balance', 'Chase / Tempo Balance', 12, 35, 'No active innings scorecard supplied.'),
      makeComponent('phase-pressure', isOdi ? 'Phase Pressure' : 'Death-Over Pressure', 6, 20, 'Overs data unavailable.'),
      makeComponent('wicket-tension', 'Wicket & Resource Tension', 6, 20, 'Wickets data unavailable.'),
      makeComponent('recent-momentum', 'Recent Momentum', 4, 15, 'Over telemetry unavailable.'),
      makeComponent('batter-bowler-duel', 'Batter vs Bowler Battle', 3, 10, 'Player duel telemetry unavailable.'),
    ];
    const totalScore = fallbackComponents.reduce((sum, c) => sum + c.score, 0);
    return {
      breakdown: { totalScore, components: fallbackComponents },
      momentum: {
        leaderTeamId: null,
        leaderName: 'Balanced',
        advantageLabel: 'Innings Telemetry Pending',
        recentRunRateDelta: null,
        summary: match.statusText,
      },
      keyMoments: [],
      alerts: [],
      tensionFactors: ['Live summary status only'],
      tensionSummary: match.statusText,
    };
  }

  const battingName = resolveTeamName(activeInnings.battingTeamId, teamsById);
  const bowlingName = resolveTeamName(activeInnings.bowlingTeamId, teamsById);
  const battingShort = resolveTeamShort(activeInnings.battingTeamId, teamsById);
  const bowlingShort = resolveTeamShort(activeInnings.bowlingTeamId, teamsById);

  const bowledBalls = parseLegalBallsFromOvers(activeInnings.overs) ?? 0;
  const ballsRemaining = Math.max(0, maxBalls - bowledBalls);
  const progressRatio = clamp(bowledBalls / maxBalls, 0, 1);
  const wktsLeft = Math.max(0, 10 - activeInnings.wickets);
  const target = typeof match.target === 'number' ? match.target : null;
  const isChase = target !== null && (allInnings.length >= 2 || Boolean(match.requiredRunRate));

  const parsedRrr = Number(match.requiredRunRate);
  const effectiveRrr =
    Number.isFinite(parsedRrr) && parsedRrr > 0
      ? parsedRrr
      : target !== null && ballsRemaining > 0
        ? Math.max(0, target - activeInnings.runs) / (ballsRemaining / 6)
        : null;

  // 1. Chase / Tempo Balance (0–35)
  let chaseScore = 18;
  let chaseDetail = `First innings pacing at ${activeInnings.runRate.toFixed(2)} RPO vs ~${expectedParRpo.toFixed(1)} par.`;

  if (isChase && target !== null && effectiveRrr !== null) {
    const runsNeeded = Math.max(0, target - activeInnings.runs);
    const rateGap = Math.abs(effectiveRrr - activeInnings.runRate);
    const chaseDiffFactor = isOdi ? 6.5 : 5.5;

    if (runsNeeded === 0) {
      chaseScore = 10;
      chaseDetail = `Target of ${target} reached.`;
    } else if (wktsLeft <= 1 && runsNeeded > (isOdi ? 30 : 18)) {
      chaseScore = 14;
      chaseDetail = `${battingShort} down to final wicket needing ${runsNeeded} from ${ballsRemaining} balls.`;
    } else {
      // Reserve 34–35 for final-2-over/tightest finishes; penalize comfortable ahead-of-rate cruises with abundant wickets.
      const baseCloseness = 33 - rateGap * chaseDiffFactor;
      const finalPhaseTightBonus =
        ballsRemaining <= (isOdi ? 24 : 14) && rateGap <= 1.0 ? 2 : 0;
      const comfortableCruisePenalty =
        effectiveRrr < activeInnings.runRate - 0.8 && wktsLeft >= 7 ? -3 : 0;
      chaseScore = baseCloseness + finalPhaseTightBonus + comfortableCruisePenalty;
      chaseDetail = `${battingShort} need ${runsNeeded} off ${ballsRemaining} balls (CRR ${activeInnings.runRate.toFixed(2)} vs RRR ${effectiveRrr.toFixed(2)}).`;
    }
  } else {
    const rpoGap = Math.abs(activeInnings.runRate - expectedParRpo);
    chaseScore = 26 - rpoGap * 3.5;
  }

  // 2. Death-Over / Phase Pressure (0–20)
  let phaseScore = 6;
  let phaseDetail = '';
  const closenessMultiplier =
    isChase && effectiveRrr !== null
      ? clamp(1 - Math.abs(effectiveRrr - activeInnings.runRate) / 6.5, 0.45, 1)
      : 0.85;

  if (isOdi) {
    if (progressRatio >= 0.8) {
      phaseScore = 20 * closenessMultiplier;
      phaseDetail = `Death overs (${activeInnings.overs}/50 ov): ${ballsRemaining} balls left in contest.`;
    } else if (progressRatio >= 0.4) {
      phaseScore = (10 + (progressRatio - 0.4) * 15) * closenessMultiplier;
      phaseDetail = `Middle-overs squeeze (${activeInnings.overs}/50 ov) shaping launch platform.`;
    } else {
      phaseScore = (5 + progressRatio * 12) * closenessMultiplier;
      phaseDetail = `Early powerplay / setting stage (${activeInnings.overs}/50 ov).`;
    }
  } else {
    if (progressRatio >= 0.75) {
      phaseScore = (17 + (progressRatio - 0.75) * 12) * closenessMultiplier;
      phaseDetail = `Death-overs climax (${activeInnings.overs}/20 ov; ${ballsRemaining} balls left).`;
    } else if (progressRatio >= 0.5) {
      phaseScore = (10 + (progressRatio - 0.5) * 24) * closenessMultiplier;
      phaseDetail = `Post-midpoint build-up (${activeInnings.overs}/20 ov) toward death overs.`;
    } else {
      phaseScore = (5 + progressRatio * 14) * closenessMultiplier;
      phaseDetail = `Opening half (${activeInnings.overs}/20 ov) establishing run rate.`;
    }
  }

  // 3. Wicket & Resource Tension (0–20)
  let wicketScore = 9;
  if (activeInnings.wickets >= 5 && activeInnings.wickets <= 7) {
    wicketScore = 18;
  } else if (activeInnings.wickets === 4) {
    wicketScore = progressRatio >= 0.7 ? 17 : 15;
  } else if (activeInnings.wickets >= 2 && activeInnings.wickets <= 3) {
    wicketScore = isChase && progressRatio > 0.6 ? 12 : 9;
  } else if (activeInnings.wickets >= 8) {
    wicketScore = 15;
  }
  const tightCluster = getTightWicketCluster(activeInnings.fallOfWickets);
  const currentOv = Math.floor(bowledBalls / 6);
  const clusterOv = tightCluster ? Math.floor((parseLegalBallsFromOvers(tightCluster.second.over) ?? 0) / 6) : -99;
  const isRecentCluster = Boolean(tightCluster && currentOv - clusterOv <= (isOdi ? 10 : 4));
  if (isRecentCluster) {
    wicketScore += 2;
  } else if (tightCluster) {
    wicketScore += 1;
  }
  const wicketDetail = `${activeInnings.wickets} wickets down (${wktsLeft} remaining)${tightCluster ? `; 2 wickets fell within ${tightCluster.gapRuns} runs (around ${tightCluster.second.over} ov)` : ''}.`;

  // 4. Recent Momentum (0–15)
  const momentumSample = getVerifiedRecentMomentum(activeInnings, centreData);
  const currentStand = activeInnings.partnerships.find((p) => p.isCurrent);
  let momentumScore = 6;

  if (momentumSample.recentRunRateDelta !== null) {
    const absDelta = Math.abs(momentumSample.recentRunRateDelta);
    momentumScore = 8 + Math.min(5, absDelta * 1.35);
    if (momentumSample.recentRunRateDelta >= 3.0) momentumScore += 2;
    else if (momentumSample.recentRunRateDelta >= 1.2) momentumScore += 1;
    // In a comfortable chase where batting side is already ahead of RRR, an attacking burst reduces nail-biter tension slightly.
    if (isChase && effectiveRrr !== null && activeInnings.runRate > effectiveRrr + 0.8 && wktsLeft >= 7) {
      momentumScore -= 2;
    }
  } else if (currentStand) {
    const standRr =
      currentStand.totalBalls > 0
        ? (currentStand.totalRuns / currentStand.totalBalls) * 6
        : 0;
    momentumScore = 7 + clamp((standRr - expectedParRpo) * 1.1 + currentStand.totalRuns / 14, 0, 6);
  }
  const momentumDetail = currentStand
    ? `${momentumSample.sourceNote} Active stand: ${currentStand.batterOne} & ${currentStand.batterTwo} (${currentStand.totalRuns} off ${currentStand.totalBalls} balls).`
    : momentumSample.sourceNote;

  // 5. Batter vs Bowler Battle (0–10)
  const creaseBatters = activeInnings.batters.filter(
    (b) => b.isAtCrease || !b.isOut,
  );
  const topCreaseBatter = [...creaseBatters].sort((a, b) => b.runs - a.runs)[0];
  const activeBowler =
    activeInnings.bowlers.find((bw) => bw.isBowling) ??
    [...activeInnings.bowlers].sort((a, b) => b.wickets - a.wickets)[0];

  let duelScore = 3;
  if (topCreaseBatter) {
    const sr = Number(topCreaseBatter.strikeRate) || 0;
    if (topCreaseBatter.runs >= 65 && sr >= expectedSr * 1.45) duelScore += 4;
    else if (topCreaseBatter.runs >= 40 && sr >= expectedSr * 1.2) duelScore += 3;
    else if (topCreaseBatter.runs >= 20 && sr >= expectedSr) duelScore += 2;
    else if (topCreaseBatter.runs >= 10) duelScore += 1;
  }
  if (activeBowler) {
    const econ = Number(activeBowler.economy) || activeInnings.runRate;
    if (activeBowler.wickets >= 3 || (activeBowler.wickets >= 2 && econ <= activeInnings.runRate - 0.8)) {
      duelScore += 3;
    } else if (activeBowler.wickets >= 1 || econ <= activeInnings.runRate) {
      duelScore += 2;
    } else {
      duelScore += 1;
    }
  }
  const duelDetail =
    topCreaseBatter && activeBowler
      ? `${topCreaseBatter.name} (${topCreaseBatter.runs}${topCreaseBatter.isOut ? '' : '*'} @ SR ${topCreaseBatter.strikeRate} vs ${expectedSr} baseline) vs ${activeBowler.name} (${activeBowler.wickets}/${activeBowler.runs}, Econ ${activeBowler.economy}).`
      : 'Crease matchup details derived from match summary.';

  const components: WorthItScoreComponent[] = [
    makeComponent('chase-balance', 'Chase / Tempo Balance', chaseScore, 35, chaseDetail),
    makeComponent(
      'phase-pressure',
      isOdi ? 'Phase & Acceleration Pressure' : 'Death-Over Pressure',
      phaseScore,
      20,
      phaseDetail,
    ),
    makeComponent('wicket-tension', 'Wicket & Resource Tension', wicketScore, 20, wicketDetail),
    makeComponent('recent-momentum', 'Recent Momentum', momentumScore, 15, momentumDetail),
    makeComponent('batter-bowler-duel', 'Batter vs Bowler Battle', duelScore, 10, duelDetail),
  ];

  const totalScore = clampInt(
    components.reduce((sum, c) => sum + c.score, 0),
    0,
    100,
  );

  // Momentum & Advantage
  let leaderTeamId: string | null = null;
  let leaderName = 'Balanced Contest';
  let advantageLabel = 'Even Balance';
  let momentumSummary = match.statusText;

  if (isChase && effectiveRrr !== null) {
    const gap = activeInnings.runRate - effectiveRrr;
    if (gap >= -0.45 && wktsLeft >= 5) {
      leaderTeamId = activeInnings.battingTeamId;
      leaderName = battingName;
      advantageLabel = gap > 0.75 ? `${battingShort} Ahead` : `${battingShort} Slight Edge`;
      momentumSummary = `${battingName} have ${wktsLeft} wickets left and CRR (${activeInnings.runRate.toFixed(2)}) ${gap >= 0 ? 'ahead of' : 'tracking'} RRR (${effectiveRrr.toFixed(2)}).`;
    } else if (effectiveRrr - activeInnings.runRate > 1.2 || wktsLeft <= 3) {
      leaderTeamId = activeInnings.bowlingTeamId;
      leaderName = bowlingName;
      advantageLabel = `${bowlingShort} Edge`;
      momentumSummary = `${bowlingName} hold pressure with ${activeInnings.wickets} wickets taken and RRR at ${effectiveRrr.toFixed(2)}.`;
    } else {
      advantageLabel = 'Knife-Edge Balance';
      momentumSummary = `CRR (${activeInnings.runRate.toFixed(2)}) and RRR (${effectiveRrr.toFixed(2)}) leave both ${battingShort} and ${bowlingShort} right in it.`;
    }
  } else {
    leaderTeamId =
      activeInnings.runRate >= expectedParRpo
        ? activeInnings.battingTeamId
        : activeInnings.bowlingTeamId;
    leaderName =
      leaderTeamId === activeInnings.battingTeamId ? battingName : bowlingName;
    advantageLabel =
      leaderTeamId === activeInnings.battingTeamId
        ? `${battingShort} Setting Pace`
        : `${bowlingShort} Containing`;
    momentumSummary = `${battingName} at ${activeInnings.runs}/${activeInnings.wickets} (${activeInnings.runRate.toFixed(2)} RPO).`;
  }

  // Key Moments
  const keyMoments: WorthItKeyMoment[] = [];
  if (isChase && target !== null && effectiveRrr !== null) {
    const runsNeeded = Math.max(0, target - activeInnings.runs);
    keyMoments.push({
      id: `${match.id}-km-chase`,
      title: `Target ${target} · ${runsNeeded} needed from ${ballsRemaining} balls`,
      detail: `Current rate ${activeInnings.runRate.toFixed(2)} vs required ${effectiveRrr.toFixed(2)} RPO.`,
      category: 'chase',
    });
  }
  if (currentStand && currentStand.totalRuns >= 25) {
    keyMoments.push({
      id: `${match.id}-km-stand`,
      title: `Active ${currentStand.totalRuns}*-run stand (${currentStand.totalBalls} balls)`,
      detail: `${currentStand.batterOne} and ${currentStand.batterTwo} steering the innings.`,
      category: 'partnership',
    });
  }
  if (tightCluster) {
    keyMoments.push({
      id: `${match.id}-km-cluster`,
      title: `Wicket cluster between ${tightCluster.first.over} and ${tightCluster.second.over} ov`,
      detail: `${tightCluster.first.batterName} & ${tightCluster.second.batterName} fell within ${tightCluster.gapRuns} runs.`,
      category: 'wicket-cluster',
    });
  }
  if (centreData && centreData.overCommentary.length > 0) {
    const latestOver = [...centreData.overCommentary]
      .filter((g) => g.inningsId === activeInnings.id)
      .sort((a, b) => a.overNumber - b.overNumber)
      .slice(-1)[0];
    if (latestOver) {
      keyMoments.push({
        id: `${match.id}-km-comm`,
        title: `Over ${latestOver.overNumber} sample (${latestOver.runsInOver} runs)`,
        detail: latestOver.summary,
        category: 'commentary',
      });
    }
  }

  // Rule-Based Alerts (non-overlapping signals across chase state, crease batter/surge, and bowling threats)
  const alerts: WorthItAlert[] = [];
  if (isChase && target !== null && effectiveRrr !== null) {
    const runsNeeded = Math.max(0, target - activeInnings.runs);
    if (ballsRemaining <= (isOdi ? 60 : 36) && Math.abs(effectiveRrr - activeInnings.runRate) <= 1.8) {
      alerts.push({
        id: `${match.id}-alert-crunch`,
        severity: 'high',
        title: `${battingShort} vs ${bowlingShort}: ${isOdi ? 'Final-Overs' : 'Death-Overs'} Crunch`,
        detail: `${runsNeeded} runs needed from ${ballsRemaining} balls (RRR ${effectiveRrr.toFixed(2)} vs CRR ${activeInnings.runRate.toFixed(2)}).`,
        triggerMetric: `ballsRemaining=${ballsRemaining}, RRR=${effectiveRrr.toFixed(2)}`,
      });
    } else if (activeInnings.runRate - effectiveRrr >= 1.0 && wktsLeft >= 6) {
      alerts.push({
        id: `${match.id}-alert-chase-control`,
        severity: 'info',
        title: `${battingShort} Ahead of Chase Rate`,
        detail: `${runsNeeded} needed from ${ballsRemaining} balls; CRR (${activeInnings.runRate.toFixed(2)}) leads RRR (${effectiveRrr.toFixed(2)}) with ${wktsLeft} wickets left.`,
        triggerMetric: `crrMinusRrr=${(activeInnings.runRate - effectiveRrr).toFixed(2)}, wktsLeft=${wktsLeft}`,
      });
    }
  }

  const hasImpactCreaseBatter = Boolean(
    topCreaseBatter &&
      !topCreaseBatter.isOut &&
      topCreaseBatter.runs >= 45 &&
      (Number(topCreaseBatter.strikeRate) || 0) >= expectedSr * 1.2,
  );

  if (hasImpactCreaseBatter && topCreaseBatter) {
    const surgeContext =
      momentumSample.recentRunRateDelta !== null && momentumSample.recentRunRateDelta >= 1.2
        ? ` Recent scoring rate climbed to ${momentumSample.recentRunRate?.toFixed(1)} RPO.`
        : '';
    alerts.push({
      id: `${match.id}-alert-batter`,
      severity: 'medium',
      title: `Impact Knock: ${topCreaseBatter.name} ${topCreaseBatter.runs}* (${topCreaseBatter.balls})`,
      detail: `Scoring at SR ${topCreaseBatter.strikeRate} against ${expectedSr} format baseline.${surgeContext}`,
      triggerMetric: `runs=${topCreaseBatter.runs}, SR=${topCreaseBatter.strikeRate}`,
    });
  } else if (momentumSample.recentRunRateDelta !== null && momentumSample.recentRunRateDelta >= 1.5) {
    // Only emit standalone scoring surge when not already explained by an active impact batter alert.
    alerts.push({
      id: `${match.id}-alert-surge`,
      severity: 'medium',
      title: `Scoring Surge (+${momentumSample.recentRunRateDelta.toFixed(1)} RPO above CRR)`,
      detail: momentumSample.sourceNote,
      triggerMetric: `recentRR=${momentumSample.recentRunRate}`,
    });
  }

  if (isRecentCluster && tightCluster) {
    alerts.push({
      id: `${match.id}-alert-cluster`,
      severity: 'high',
      title: `Recent Wicket Cluster (${bowlingShort} Strike)`,
      detail: `${tightCluster.first.batterName} & ${tightCluster.second.batterName} dismissed within ${tightCluster.gapRuns} runs up to ${tightCluster.second.over} overs.`,
      triggerMetric: `gapRuns=${tightCluster.gapRuns}, over=${tightCluster.second.over}`,
    });
  } else if (
    activeBowler &&
    (activeBowler.wickets >= 3 ||
      (activeBowler.wickets >= 2 &&
        (Number(activeBowler.economy) || activeInnings.runRate) <= activeInnings.runRate - 0.8))
  ) {
    alerts.push({
      id: `${match.id}-alert-bowler`,
      severity: 'medium',
      title: `Key Spell: ${activeBowler.name} (${activeBowler.wickets}/${activeBowler.runs})`,
      detail: `Bowling at economy ${activeBowler.economy} against innings rate ${activeInnings.runRate.toFixed(2)}.`,
      triggerMetric: `wickets=${activeBowler.wickets}, econ=${activeBowler.economy}`,
    });
  }

  const tensionFactors = [
    chaseDetail,
    phaseDetail,
    wicketDetail,
    ...(topCreaseBatter ? [`At crease: ${topCreaseBatter.name} ${topCreaseBatter.runs}${topCreaseBatter.isOut ? '' : '*'}`] : []),
  ];

  return {
    breakdown: { totalScore, components },
    momentum: {
      leaderTeamId,
      leaderName,
      advantageLabel,
      recentRunRateDelta: momentumSample.recentRunRateDelta,
      summary: momentumSummary,
    },
    keyMoments,
    alerts,
    tensionFactors,
    tensionSummary: chaseDetail,
  };
}

function evaluateTestLive(
  match: Match,
  activeInnings: NormalizedInningsSnapshot | null,
  allInnings: NormalizedInningsSnapshot[],
  centreData: MatchCentreData | null | undefined,
  teamsById: Record<string, Team>,
  config: WorthItScoringConfig,
): {
  breakdown: WorthItScoreBreakdown;
  momentum: WorthItMomentum;
  keyMoments: WorthItKeyMoment[];
  alerts: WorthItAlert[];
  tensionFactors: string[];
  tensionSummary: string;
} {
  if (!activeInnings) {
    const fallbackComponents: WorthItScoreComponent[] = [
      makeComponent('innings-closeness', 'Innings Deficit / Lead Closeness', 12, 35, 'No active innings scorecard supplied.'),
      makeComponent('session-inflection', 'New-Ball & Session Inflection', 10, 25, 'Overs data unavailable.'),
      makeComponent('wicket-resistance', 'Wicket Clusters vs Resistance', 8, 20, 'Wickets & partnership data unavailable.'),
      makeComponent('batter-bowler-battles', 'Individual Batter / Bowler Battles', 6, 20, 'Player duel telemetry unavailable.'),
    ];
    const totalScore = fallbackComponents.reduce((sum, c) => sum + c.score, 0);
    return {
      breakdown: { totalScore, components: fallbackComponents },
      momentum: {
        leaderTeamId: null,
        leaderName: 'Balanced',
        advantageLabel: 'Innings Telemetry Pending',
        recentRunRateDelta: null,
        summary: match.statusText,
      },
      keyMoments: [],
      alerts: [],
      tensionFactors: ['Live Test summary status only'],
      tensionSummary: match.statusText,
    };
  }

  const battingName = resolveTeamName(activeInnings.battingTeamId, teamsById);
  const bowlingName = resolveTeamName(activeInnings.bowlingTeamId, teamsById);
  const battingShort = resolveTeamShort(activeInnings.battingTeamId, teamsById);
  const bowlingShort = resolveTeamShort(activeInnings.bowlingTeamId, teamsById);

  // 1. Innings Deficit / Lead Closeness (0–35) — never uses RRR or ballsRemaining
  let closenessScore = 20;
  let closenessDetail = `${activeInnings.label} at ${activeInnings.runs}/${activeInnings.wickets} (${activeInnings.overs} ov).`;
  let deficitOrMargin: number | null = null;

  if (allInnings.length >= 2) {
    const batTotal = allInnings
      .filter((i) => i.battingTeamId === activeInnings.battingTeamId)
      .reduce((sum, i) => sum + i.runs, 0);
    const bowlTotal = allInnings
      .filter((i) => i.battingTeamId === activeInnings.bowlingTeamId)
      .reduce((sum, i) => sum + i.runs, 0);
    deficitOrMargin = bowlTotal - batTotal; // positive => batting side trails

    const absGap = Math.abs(deficitOrMargin);
    if (absGap <= 85) {
      closenessScore = 33 - absGap * 0.05;
    } else if (absGap <= 160) {
      closenessScore = 28 - (absGap - 85) * 0.12;
    } else {
      closenessScore = Math.max(8, 19 - (absGap - 160) * 0.05);
    }

    closenessDetail =
      deficitOrMargin > 0
        ? `${battingShort} trail ${bowlingShort} by ${deficitOrMargin} runs with ${10 - activeInnings.wickets} wickets in hand.`
        : deficitOrMargin < 0
          ? `${battingShort} lead ${bowlingShort} by ${Math.abs(deficitOrMargin)} runs with ${10 - activeInnings.wickets} wickets in hand.`
          : `Scores level between ${battingShort} and ${bowlingShort}.`;
  } else {
    closenessScore = 18 + (activeInnings.wickets >= 3 && activeInnings.wickets <= 7 ? 5 : 2);
  }

  // 2. New-Ball & Session Inflection (0–25)
  const oversDecimal = parseOversDecimalStrict(activeInnings.overs) ?? 0;
  const oversToNewBall = oversDecimal < 80 ? Number((80 - oversDecimal).toFixed(1)) : null;
  let sessionScore = 12;
  let sessionDetail = `Innings at ${activeInnings.overs} overs.`;

  if (oversToNewBall !== null && oversToNewBall <= 12 && oversToNewBall >= 0) {
    sessionScore = 24 - Math.max(0, oversToNewBall - 4) * 0.35;
    sessionDetail = `Second new ball due in ~${Math.ceil(oversToNewBall)} overs (${activeInnings.overs} ov bowled).`;
  } else if (oversDecimal >= 80 && oversDecimal <= 92) {
    sessionScore = 23;
    sessionDetail = `Hard second new ball in play (${activeInnings.overs} ov).`;
  } else if (allInnings.length >= 3) {
    sessionScore = 21;
    sessionDetail = `Late-match innings #${activeInnings.inningsNumber} (${activeInnings.overs} ov).`;
  } else if (oversDecimal >= 50) {
    sessionScore = 16;
    sessionDetail = `Old-ball phase (${activeInnings.overs} ov) before the 80-over new ball.`;
  } else {
    sessionScore = 13;
    sessionDetail = `Establishing first-innings platform (${activeInnings.overs} ov).`;
  }

  // 3. Wicket Clusters vs Resistance (0–20)
  const currentStand = activeInnings.partnerships.find((p) => p.isCurrent);
  const bestStand = [...activeInnings.partnerships].sort((a, b) => b.totalRuns - a.totalRuns)[0];
  const tightCluster = getTightWicketCluster(activeInnings.fallOfWickets);
  let resistanceScore = 8;

  if (activeInnings.wickets >= 5 && activeInnings.wickets <= 7) {
    resistanceScore += 5;
  } else if (activeInnings.wickets >= 2 && activeInnings.wickets <= 4) {
    resistanceScore += 3;
  }
  if (currentStand && currentStand.totalRuns >= 30) resistanceScore += 3;
  if (tightCluster) {
    resistanceScore += 3;
  } else if (bestStand && bestStand.totalRuns >= 80 && allInnings.length >= 3) {
    resistanceScore += 2;
  }

  const resistanceDetail = `${activeInnings.wickets} wickets down${currentStand ? `; active ${currentStand.totalRuns}-run stand (${currentStand.batterOne} & ${currentStand.batterTwo})` : ''}${tightCluster ? `; earlier double strike in ${tightCluster.gapRuns} runs` : ''}.`;

  // 4. Individual Batter & Bowler Battles (0–20)
  const allBatters = allInnings.flatMap((i) => i.batters);
  const allBowlers = allInnings.flatMap((i) => i.bowlers);
  const activeCreaseBatter = [...activeInnings.batters.filter((b) => !b.isOut || b.isAtCrease)].sort(
    (a, b) => b.runs - a.runs,
  )[0];
  const activeBowler =
    activeInnings.bowlers.find((bw) => bw.isBowling) ??
    [...activeInnings.bowlers].sort((a, b) => b.wickets - a.wickets)[0];
  const leadWicketTaker = [...activeInnings.bowlers].sort((a, b) => b.wickets - a.wickets)[0];
  const overallTopBowler = [...allBowlers].sort((a, b) => b.wickets - a.wickets)[0];

  let battleScore = 4;
  if (activeCreaseBatter) {
    const sr = Number(activeCreaseBatter.strikeRate) || 0;
    if (activeCreaseBatter.runs >= 100) battleScore += 8;
    else if (activeCreaseBatter.runs >= 75) battleScore += 6;
    else if (activeCreaseBatter.runs >= 45) battleScore += 4;
    else if (activeCreaseBatter.runs >= 20) battleScore += 2;
    if (sr >= config.testExpectedStrikeRate) battleScore += 1;
  } else if (allBatters.length > 0) {
    battleScore += 3;
  }

  if (leadWicketTaker) {
    if (leadWicketTaker.wickets >= 4) battleScore += 7;
    else if (leadWicketTaker.wickets >= 3) battleScore += 5;
    else if (leadWicketTaker.wickets >= 2) battleScore += 3;
    else battleScore += 2;
    if (
      activeBowler &&
      activeBowler.isBowling &&
      (Number(activeBowler.economy) || activeInnings.runRate) <= activeInnings.runRate
    ) {
      battleScore += 1;
    }
  } else if (overallTopBowler && overallTopBowler.wickets >= 3) {
    battleScore += 4;
  }

  const battleBowler = leadWicketTaker ?? activeBowler;
  const battleDetail =
    activeCreaseBatter && battleBowler
      ? `${activeCreaseBatter.name} (${activeCreaseBatter.runs}*, ${activeCreaseBatter.balls}b) anchoring vs ${battleBowler.name} (${battleBowler.wickets}/${battleBowler.runs}, Econ ${battleBowler.economy}).`
      : 'Derived from Test innings summary.';

  const components: WorthItScoreComponent[] = [
    makeComponent('innings-closeness', 'Innings Deficit / Lead Closeness', closenessScore, 35, closenessDetail),
    makeComponent('session-inflection', 'New-Ball & Session Inflection', sessionScore, 25, sessionDetail),
    makeComponent('wicket-resistance', 'Wicket Clusters vs Resistance', resistanceScore, 20, resistanceDetail),
    makeComponent('batter-bowler-battles', 'Individual Batter / Bowler Battles', battleScore, 20, battleDetail),
  ];

  const totalScore = clampInt(
    components.reduce((sum, c) => sum + c.score, 0),
    0,
    100,
  );

  // Momentum & Advantage
  const momentumSample = getVerifiedRecentMomentum(activeInnings, centreData);
  let leaderTeamId: string | null = null;
  let leaderName = 'Evenly Poised';
  let advantageLabel = 'In the Balance';
  let momentumSummary = closenessDetail;

  if (deficitOrMargin !== null) {
    if (deficitOrMargin > 90 && activeInnings.wickets >= 5) {
      leaderTeamId = activeInnings.bowlingTeamId;
      leaderName = bowlingName;
      advantageLabel = `${bowlingShort} Slight Edge`;
      momentumSummary = `${bowlingName} lead by ${deficitOrMargin} runs with ${activeInnings.wickets} wickets taken.`;
    } else if (deficitOrMargin < -50 && activeInnings.wickets <= 7) {
      leaderTeamId = activeInnings.battingTeamId;
      leaderName = battingName;
      advantageLabel = `${battingShort} Ahead`;
      momentumSummary = `${battingName} lead by ${Math.abs(deficitOrMargin)} runs with ${10 - activeInnings.wickets} wickets left.`;
    } else {
      advantageLabel = 'Session Battle';
      momentumSummary = `${closenessDetail} ${sessionDetail}`;
    }
  }

  const keyMoments: WorthItKeyMoment[] = [];
  if (oversToNewBall !== null && oversToNewBall <= 12) {
    keyMoments.push({
      id: `${match.id}-km-newball`,
      title: `Second new ball due in ~${Math.ceil(oversToNewBall)} overs`,
      detail: sessionDetail,
      category: 'new-ball',
    });
  }
  if (currentStand && currentStand.totalRuns >= 25) {
    keyMoments.push({
      id: `${match.id}-km-stand`,
      title: `Active ${currentStand.totalRuns}*-run stand`,
      detail: `${currentStand.batterOne} & ${currentStand.batterTwo} (${currentStand.totalBalls} balls).`,
      category: 'partnership',
    });
  }
  if (tightCluster) {
    keyMoments.push({
      id: `${match.id}-km-fow`,
      title: `Wicket cluster around ${tightCluster.second.over} overs`,
      detail: `Two dismissals separated by ${tightCluster.gapRuns} runs.`,
      category: 'wicket-cluster',
    });
  }

  const alerts: WorthItAlert[] = [];
  if (oversToNewBall !== null && oversToNewBall <= 10) {
    alerts.push({
      id: `${match.id}-alert-newball`,
      severity: 'high',
      title: `${bowlingShort} vs ${battingShort}: New Ball Due in ~${Math.ceil(oversToNewBall)} Overs`,
      detail: `${battingShort} at ${activeInnings.runs}/${activeInnings.wickets} (${activeInnings.overs} ov)${deficitOrMargin !== null && deficitOrMargin > 0 ? `, trailing by ${deficitOrMargin}` : ''}.`,
      triggerMetric: `overs=${activeInnings.overs}, newBallAt=80.0`,
    });
  }
  if (activeCreaseBatter && activeCreaseBatter.runs >= 75) {
    alerts.push({
      id: `${match.id}-alert-milestone`,
      severity: 'medium',
      title: `Crease Anchor: ${activeCreaseBatter.name} on ${activeCreaseBatter.runs}*`,
      detail: `Has faced ${activeCreaseBatter.balls} balls (SR ${activeCreaseBatter.strikeRate}) in ${activeInnings.label}.`,
      triggerMetric: `runs=${activeCreaseBatter.runs}`,
    });
  }

  return {
    breakdown: { totalScore, components },
    momentum: {
      leaderTeamId,
      leaderName,
      advantageLabel,
      recentRunRateDelta: momentumSample.recentRunRateDelta,
      summary: momentumSummary,
    },
    keyMoments,
    alerts,
    tensionFactors: [closenessDetail, sessionDetail, resistanceDetail],
    tensionSummary: `${closenessDetail} ${sessionDetail}`,
  };
}

function evaluateUpcomingMatch(
  match: Match,
  centreData: MatchCentreData | null | undefined,
  teamsById: Record<string, Team>,
): {
  breakdown: WorthItScoreBreakdown;
  momentum: WorthItMomentum;
  keyMoments: WorthItKeyMoment[];
  alerts: WorthItAlert[];
  tensionFactors: string[];
  tensionSummary: string;
} {
  const home = teamsById[match.homeTeamId];
  const away = teamsById[match.awayTeamId];
  const homeName = home?.name ?? match.homeTeamId.toUpperCase();
  const awayName = away?.name ?? match.awayTeamId.toUpperCase();

  const winRate = (team: Team | undefined): number => {
    if (!team || team.recentForm.length === 0) return 0.5;
    const wins = team.recentForm.filter((r) => r === 'W').length;
    return wins / team.recentForm.length;
  };

  // 1. Recent Form Clash (0–30): avoid high fixed floor so pre-match hype doesn't outscore active live tension.
  const homeWr = winRate(home);
  const awayWr = winRate(away);
  const combinedForm = (homeWr + awayWr) / 2;
  const formParity = 1 - Math.abs(homeWr - awayWr);
  const formScore = 4 + combinedForm * 14 + formParity * 10;
  const formDetail = `${home?.shortName ?? 'HOME'} form ${home?.recentForm.join('') ?? 'N/A'} vs ${away?.shortName ?? 'AWAY'} form ${away?.recentForm.join('') ?? 'N/A'}.`;

  // 2. Head-to-Head Parity (0–25): scale cleanly without inflation from synthetic default splits.
  const h2h = centreData?.headToHead;
  let h2hScore = 11;
  let h2hDetail = 'No head-to-head sample table supplied; neutral baseline applied.';
  if (h2h && h2h.totalSampleMeetings > 0) {
    const diffRatio = Math.abs(h2h.homeTeamWins - h2h.awayTeamWins) / h2h.totalSampleMeetings;
    const isSyntheticSample = !centreData || centreData.inningsDetails.length === 0;
    const maxWeight = isSyntheticSample ? 18 : 23;
    h2hScore = 6 + (1 - diffRatio) * (maxWeight - 6);
    h2hDetail = `${h2h.sampleWindowLabel}: ${home?.shortName ?? 'Home'} ${h2h.homeTeamWins} – ${h2h.awayTeamWins} ${away?.shortName ?? 'Away'} (${h2h.drawsOrTies} draw/tie).`;
  }

  // 3. Fixture Stakes & Series Importance (0–25)
  const contextText = `${match.series} ${match.statusText} ${match.worthItTag}`.toLowerCase();
  let stakesScore = 11;
  if (/(eliminator|final|decider|knockout|semifinal)/.test(contextText)) {
    stakesScore = 22;
  } else if (/(border-gavaskar|test|trophy|marquee|rivalry)/.test(contextText)) {
    stakesScore = 20;
  } else if (/(series|cup)/.test(contextText)) {
    stakesScore = 14;
  }
  const stakesDetail = `${match.series} (${match.format}) — ${match.statusText}.`;

  // 4. Venue & Format Context (0–20)
  const formatBase = match.format === 'TEST' ? 12 : match.format === 'T20' || match.format === 'T20I' ? 11 : 10;
  const snapshotBonus = /high-scoring|semifinal|decider|bounce/.test(match.aiSnapshot.toLowerCase()) ? 3 : 1;
  const venueScore = formatBase + snapshotBonus;
  const venueDetail = `${match.venue}, ${match.city} · ${match.displayDate} ${match.displayTime}.`;

  const components: WorthItScoreComponent[] = [
    makeComponent('recent-form', 'Team Recent Form Clash', formScore, 30, formDetail),
    makeComponent('h2h-parity', 'Head-to-Head Parity', h2hScore, 25, h2hDetail),
    makeComponent('fixture-stakes', 'Series Stakes & Importance', stakesScore, 25, stakesDetail),
    makeComponent('venue-format', 'Venue & Format Anticipation', venueScore, 20, venueDetail),
  ];

  const totalScore = clampInt(
    components.reduce((sum, c) => sum + c.score, 0),
    0,
    100,
  );

  return {
    breakdown: { totalScore, components },
    momentum: {
      leaderTeamId: null,
      leaderName: 'Pre-Match Neutral',
      advantageLabel: 'Awaiting Toss & 1st Ball',
      recentRunRateDelta: null,
      summary: `${homeName} vs ${awayName} has not started; no live innings or momentum telemetry exists yet.`,
    },
    keyMoments: [
      {
        id: `${match.id}-km-pre`,
        title: `Scheduled ${match.format} at ${match.venue}`,
        detail: `${match.displayDate} · ${match.displayTime}. ${match.aiSnapshot}`,
        category: 'pre-match',
      },
    ],
    alerts: [
      {
        id: `${match.id}-alert-pre`,
        severity: 'info',
        title: `Upcoming Preview: ${home?.shortName ?? match.homeTeamId.toUpperCase()} vs ${away?.shortName ?? match.awayTeamId.toUpperCase()}`,
        detail: `Pre-match anticipation index (${totalScore}/100) based on team form, head-to-head balance, and fixture stakes.`,
        triggerMetric: `status=upcoming, index=${totalScore}`,
      },
    ],
    tensionFactors: [formDetail, h2hDetail, stakesDetail],
    tensionSummary: `Pre-match anticipation only (${match.displayDate} · ${match.displayTime}); live match tension begins after the first ball.`,
  };
}

function extractMarginFromStatusText(statusText: string): {
  type: 'runs' | 'wickets' | null;
  value: number | null;
} {
  const runsMatch = /won by\s+(\d+)\s+runs?/i.exec(statusText);
  if (runsMatch) return { type: 'runs', value: Number(runsMatch[1]) };
  const wktsMatch = /won by\s+(\d+)\s+wickets?/i.exec(statusText);
  if (wktsMatch) return { type: 'wickets', value: Number(wktsMatch[1]) };
  return { type: null, value: null };
}

function evaluateCompletedMatch(
  match: Match,
  allInnings: NormalizedInningsSnapshot[],
  centreData: MatchCentreData | null | undefined,
  teamsById: Record<string, Team>,
  hasSummaryScorecardConflict: boolean,
): {
  breakdown: WorthItScoreBreakdown;
  momentum: WorthItMomentum;
  keyMoments: WorthItKeyMoment[];
  alerts: WorthItAlert[];
  tensionFactors: string[];
  tensionSummary: string;
} {
  const homeName = resolveTeamName(match.homeTeamId, teamsById);
  const awayName = resolveTeamName(match.awayTeamId, teamsById);

  // Use detailed inningsDetails first when available (already ordered first in normalizeInningsSnapshots).
  const hasDetailedInnings = Boolean(centreData && centreData.inningsDetails.length > 0);
  const totalsByTeam = new Map<string, number>();
  allInnings.forEach((inn) => {
    totalsByTeam.set(
      inn.battingTeamId,
      (totalsByTeam.get(inn.battingTeamId) ?? 0) + inn.runs,
    );
  });

  const teamIds = [...totalsByTeam.keys()];
  const detailedMarginRuns =
    teamIds.length === 2
      ? Math.abs((totalsByTeam.get(teamIds[0]) ?? 0) - (totalsByTeam.get(teamIds[1]) ?? 0))
      : null;

  const statusMargin = extractMarginFromStatusText(match.statusText);
  const summaryMarginDiff =
    match.innings.length === 2
      ? Math.abs(match.innings[0].runs - match.innings[1].runs)
      : null;

  const summaryDiffMatchesStatus =
    statusMargin.type === 'runs' &&
    summaryMarginDiff !== null &&
    summaryMarginDiff === statusMargin.value;

  const detailedMatchesStatus =
    statusMargin.type === 'runs' &&
    detailedMarginRuns !== null &&
    detailedMarginRuns === statusMargin.value;

  // 1. Margin Closeness (0–40)
  let marginScore = 20;
  let marginDetail = match.statusText;
  const finalInnings = allInnings[allInnings.length - 1];
  const isFinalOverFinish =
    (match.format === 'T20' || match.format === 'T20I') &&
    Boolean(finalInnings) &&
    (parseLegalBallsFromOvers(finalInnings.overs) ?? 0) >= 115;

  if (match.format === 'TEST') {
    if (hasDetailedInnings && detailedMarginRuns !== null) {
      // Trust verified detailed multi-innings aggregate rather than incomplete summary array.
      marginScore =
        detailedMarginRuns <= 25
          ? 39
          : detailedMarginRuns <= 55
            ? 36
            : detailedMarginRuns <= 100
              ? 28
              : 18;
      marginDetail = `Detailed ${allInnings.length}-innings Test margin: ${detailedMarginRuns} runs (${match.statusText}).`;
      if (hasSummaryScorecardConflict) {
        marginDetail += ' Summary innings differed and was excluded.';
      }
    } else if (hasSummaryScorecardConflict || !summaryDiffMatchesStatus) {
      // Avoid relying on conflicting summary numbers when detailed innings are absent.
      marginScore = 20;
      marginDetail = `Conservative baseline applied: summary innings margin conflicts with "${match.statusText}".`;
    } else if (summaryMarginDiff !== null) {
      marginScore = summaryMarginDiff <= 55 ? 34 : 24;
    }
  } else if (statusMargin.type === 'wickets' && statusMargin.value !== null) {
    marginScore = statusMargin.value <= 2 ? 39 : statusMargin.value <= 4 ? 36 : statusMargin.value <= 6 ? 27 : 19;
    if (isFinalOverFinish && statusMargin.value <= 5) {
      marginScore = Math.min(40, marginScore + 3);
    }
    marginDetail = `${match.statusText}`;
  } else if (statusMargin.type === 'runs' && statusMargin.value !== null) {
    const trustMargin = hasDetailedInnings
      ? !hasSummaryScorecardConflict || detailedMatchesStatus
      : summaryDiffMatchesStatus;
    if (!trustMargin) {
      marginScore = 20;
      marginDetail = `Conservative margin applied due to scorecard conflict (${match.statusText}).`;
    } else {
      const m = statusMargin.value;
      const tightThreshold = match.format === 'ODI' ? 20 : 10;
      const closeThreshold = match.format === 'ODI' ? 50 : 22;
      marginScore = m <= tightThreshold ? 37 : m <= closeThreshold ? 25 : 18;
    }
  }

  // 2. Scoring Intensity (0–25)
  const avgRunRate =
    allInnings.length > 0
      ? allInnings.reduce((sum, i) => sum + i.runRate, 0) / allInnings.length
      : 0;
  const parRate = match.format === 'TEST' ? 3.4 : match.format === 'ODI' ? 5.6 : 8.5;
  const intensityScore =
    avgRunRate > 0 ? 13 + clamp((avgRunRate - parRate + 0.8) * 4.2, 0, 11) : 11;
  const intensityDetail =
    avgRunRate > 0
      ? `Aggregate scoring tempo ${avgRunRate.toFixed(2)} RPO across ${allInnings.length} innings.`
      : 'Innings scoring rates unavailable.';

  // 3. Momentum Swings / Partnerships & FoW (0–20)
  // Normalize stand threshold by format so 50-over totals do not artificially outscore 20-over thrillers.
  const standThreshold = match.format === 'T20' || match.format === 'T20I' ? 32 : 55;
  const partnerships = allInnings.flatMap((i) => i.partnerships);
  const bigStands = partnerships.filter((p) => p.totalRuns >= standThreshold).length;
  const hasCluster = allInnings.some((i) => getTightWicketCluster(i.fallOfWickets) !== null);
  const swingsScore =
    7 +
    Math.min(6, bigStands * 2) +
    (hasCluster ? 4 : 1) +
    (isFinalOverFinish ? 2 : 0);
  const swingsDetail = `${bigStands} partnership(s) of ${standThreshold}+ runs${hasCluster ? ' with tight wicket cluster swings' : ''}.`;

  // 4. Standout Performances (0–15)
  const topBatter = allInnings
    .flatMap((i) => i.batters)
    .sort((a, b) => b.runs - a.runs)[0];
  const topBowler = allInnings
    .flatMap((i) => i.bowlers)
    .sort((a, b) => b.wickets - a.wickets)[0];
  let perfScore = 5;
  const highBatterMark = match.format === 'T20' || match.format === 'T20I' ? 65 : 85;
  const solidBatterMark = match.format === 'T20' || match.format === 'T20I' ? 40 : 55;
  if (topBatter && topBatter.runs >= highBatterMark) perfScore += 5;
  else if (topBatter && topBatter.runs >= solidBatterMark) perfScore += 3;
  if (topBowler && topBowler.wickets >= 4) perfScore += 5;
  else if (topBowler && topBowler.wickets >= 3) perfScore += 3;
  else if (topBowler && topBowler.wickets >= 2) perfScore += 2;

  const perfDetail =
    topBatter || topBowler
      ? `Top marks: ${topBatter ? `${topBatter.name} ${topBatter.runs}` : 'N/A'}${topBowler ? ` · ${topBowler.name} ${topBowler.wickets}/${topBowler.runs}` : ''}.`
      : match.keyPerformers?.join(' · ') ?? 'Key performers from match summary.';

  const components: WorthItScoreComponent[] = [
    makeComponent('margin-closeness', 'Final Margin Closeness', marginScore, 40, marginDetail),
    makeComponent('scoring-intensity', 'Scoring Intensity', intensityScore, 25, intensityDetail),
    makeComponent('momentum-swings', 'Momentum Swings', swingsScore, 20, swingsDetail),
    makeComponent('standout-performances', 'Standout Performances', perfScore, 15, perfDetail),
  ];

  const totalScore = clampInt(
    components.reduce((sum, c) => sum + c.score, 0),
    0,
    100,
  );

  const lowerStatus = match.statusText.toLowerCase();
  const winnerTeam =
    lowerStatus.includes(homeName.toLowerCase())
      ? match.homeTeamId
      : lowerStatus.includes(awayName.toLowerCase())
        ? match.awayTeamId
        : null;
  const winnerName = winnerTeam ? resolveTeamName(winnerTeam, teamsById) : 'Result Decided';

  return {
    breakdown: { totalScore, components },
    momentum: {
      leaderTeamId: winnerTeam,
      leaderName: winnerName,
      advantageLabel: 'Final Result',
      recentRunRateDelta: null,
      summary: match.statusText,
    },
    keyMoments: [
      {
        id: `${match.id}-km-result`,
        title: match.statusText,
        detail: match.aiSnapshot,
        category: 'result',
      },
    ],
    alerts: [],
    tensionFactors: [marginDetail, swingsDetail, perfDetail],
    tensionSummary: `Completed fixture (${match.displayDate}): ${match.statusText}.`,
  };
}

/**
 * Computes a pure, deterministic Worth-It Radar analysis for any match across
 * T20, T20I, ODI, and Test formats without modifying or inventing cricket data.
 */
export function analyzeWorthItMatch(
  match: Match,
  centreData: MatchCentreData | null | undefined,
  teamsById: Record<string, Team>,
  config: WorthItScoringConfig = DEFAULT_WORTH_IT_CONFIG,
): WorthItMatchAnalysis {
  const safeTeamsById = teamsById ?? {};
  const datasetSource = detectDatasetSource(match, centreData);
  const {
    hasSummaryScorecardConflict,
    hasInternalArithmeticInconsistency,
    hasIncompleteData,
    issues,
    limitations,
  } = inspectDataLimitations(match, centreData);

  const allInnings = normalizeInningsSnapshots(match, centreData);
  const activeInnings =
    allInnings.find((inn) => inn.isBatting) ??
    allInnings[allInnings.length - 1] ??
    null;

  // Reuse defaultMatchExplanationProvider when detailed MatchCentreData is available.
  const intelligence: MatchIntelligenceInsight | null = centreData
    ? defaultMatchExplanationProvider.generateExplanation(
        { match, centreData, teamsById: safeTeamsById },
        'advanced',
      )
    : null;

  let indexKind: WorthItIndexKind;
  let evaluation: {
    breakdown: WorthItScoreBreakdown;
    momentum: WorthItMomentum;
    keyMoments: WorthItKeyMoment[];
    alerts: WorthItAlert[];
    tensionFactors: string[];
    tensionSummary: string;
  };

  if (match.status === 'upcoming') {
    indexKind = 'pre-match-anticipation';
    evaluation = evaluateUpcomingMatch(match, centreData, safeTeamsById);
  } else if (match.status === 'completed') {
    indexKind = 'completed-replay';
    evaluation = evaluateCompletedMatch(
      match,
      allInnings,
      centreData,
      safeTeamsById,
      hasSummaryScorecardConflict,
    );
  } else {
    indexKind = 'live-excitement';
    evaluation =
      match.format === 'TEST'
        ? evaluateTestLive(
            match,
            activeInnings,
            allInnings,
            centreData,
            safeTeamsById,
            config,
          )
        : evaluateLimitedOversLive(
            match,
            activeInnings,
            allInnings,
            centreData,
            safeTeamsById,
            config,
          );
  }

  // Enrich turning-point key moment from existing MatchIntelligence provider when present.
  const keyMoments = [...evaluation.keyMoments];
  if (intelligence) {
    const alreadyHasTurning = keyMoments.some(
      (km) => km.title === intelligence.turningPoint.headline,
    );
    if (!alreadyHasTurning) {
      keyMoments.push({
        id: `${match.id}-km-intel`,
        title: intelligence.turningPoint.headline,
        detail: intelligence.turningPoint.detail,
        category:
          match.status === 'upcoming'
            ? 'pre-match'
            : match.status === 'completed'
              ? 'result'
              : 'partnership',
      });
    }
  }

  const excitementScore = clampInt(evaluation.breakdown.totalScore, 0, 100);
  const scoreLabel = getScoreLabel(excitementScore);
  const tensionLevel = getTensionLevel(excitementScore, indexKind);

  return {
    matchId: match.id,
    format: match.format,
    status: match.status,
    indexKind,
    excitementScore,
    scoreLabel,
    breakdown: evaluation.breakdown,
    tension: {
      level: tensionLevel,
      summary: evaluation.tensionSummary,
      keyFactors: evaluation.tensionFactors,
    },
    momentum: evaluation.momentum,
    keyMoments,
    alerts: evaluation.alerts,
    dataBasis: {
      datasetSource,
      isSimulatedData: true,
      hasSummaryScorecardConflict,
      hasInternalArithmeticInconsistency,
      hasIncompleteData,
      issues,
      limitations,
    },
  };
}

const STATUS_PRIORITY: Record<MatchStatus, number> = {
  live: 0,
  upcoming: 1,
  completed: 2,
};

/**
 * Ranks Worth-It Radar analyses deterministically:
 * live excitement first, pre-match anticipation second, completed replay third,
 * ordered descending by excitementScore within each tier.
 */
export function rankMatchesForRadar(
  analyses: WorthItMatchAnalysis[],
): WorthItMatchAnalysis[] {
  return [...analyses].sort((a, b) => {
    const statusDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (statusDiff !== 0) return statusDiff;
    if (b.excitementScore !== a.excitementScore) {
      return b.excitementScore - a.excitementScore;
    }
    return a.matchId.localeCompare(b.matchId);
  });
}
