import type {
  BattingHand,
  ExplanationMode,
  FallOfWicket,
  InningsDetail,
  InningsExtras,
  InningsScore,
  Match,
  MatchCentreData,
  MatchFormat,
  MatchIntelligenceInsight,
  MatchStatus,
  OverCommentaryGroup,
  Partnership,
  PlayerRole,
  Team,
} from '../types/cricket';
import { defaultMatchExplanationProvider } from './matchIntelligence';
import {
  annotateMatchCentreCommentary,
  type MatchCentreCanonicalNotation,
} from './cricketNotation';

export type MatchDatasetSourceType =
  | 'authored-sample'
  | 'synthetic-summary'
  | 'match-summary-only';

export interface MatchContextTeam {
  id: string;
  name: string;
  shortName: string;
}

export interface MatchContextBatter {
  name: string;
  battingPosition: number;
  playerRole: PlayerRole;
  battingHand: BattingHand;
  roleTag: 'C' | 'WK' | 'C · WK' | null;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: string;
  dismissal: string;
  isOut: boolean;
  isAtCrease: boolean;
}

export interface MatchContextBowler {
  name: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: string;
  isBowling: boolean;
}

export interface MatchContextInnings {
  id: string;
  inningsNumber: number;
  label: string;
  battingTeam: MatchContextTeam;
  bowlingTeam: MatchContextTeam;
  runs: number;
  wickets: number;
  overs: string;
  runRate: string;
  isBatting: boolean;
  declared: boolean;
  battingScorecard: MatchContextBatter[];
  bowlingScorecard: MatchContextBowler[];
  extras: InningsExtras;
  fallOfWickets: FallOfWicket[];
  partnerships: Partnership[];
  didNotBat: string[];
}

export interface MatchContextCommentary {
  availability: 'none' | 'partial-sample';
  totalSampleOversIncluded: number;
  note: string;
  overs: OverCommentaryGroup[];
}

export interface MatchContextChase {
  target: number | null;
  requiredRunRate: string | null;
  ballsRemaining: number | null;
  ballsRemainingSourceNote: string;
}

export interface MatchContextDataQuality {
  datasetSource: MatchDatasetSourceType;
  isSimulatedData: boolean;
  hasSummaryScorecardConflict: boolean;
  discrepancies: string[];
  shotMapStatus: 'simulated-reconciled' | 'none';
  shotMapDeliveryCount: number;
  shotMapNote: string;
}

export interface MatchContext {
  matchId: string;
  series: string;
  format: MatchFormat;
  status: MatchStatus;
  venue: string;
  city: string;
  displayDate: string;
  displayTime: string;
  statusText: string;
  toss: string | null;
  teams: {
    home: MatchContextTeam;
    away: MatchContextTeam;
  };
  chase: MatchContextChase;
  currentInningsId: string | null;
  currentInningsLabel: string | null;
  innings: MatchContextInnings[];
  matchSummaryInnings: InningsScore[];
  commentary: MatchContextCommentary;
  matchIntelligence: MatchIntelligenceInsight | null;
  pitchNote: string | null;
  weatherNote: string | null;
  dataQuality: MatchContextDataQuality;
}

export interface BuildMatchContextOptions {
  explanationMode?: ExplanationMode;
}

const LIMITED_OVERS_MAX_OVERS: Partial<Record<MatchFormat, number>> = {
  T20: 20,
  T20I: 20,
  ODI: 50,
};

function resolveTeam(
  teamId: string,
  teamsById: Record<string, Team>,
): MatchContextTeam {
  const team = teamsById?.[teamId];
  return {
    id: teamId,
    name: team?.name ?? teamId,
    shortName: team?.shortName ?? teamId.toUpperCase(),
  };
}

/**
 * Parses overs string strictly in cricket `O` or `O.B` format (B in 0..5).
 * Returns null if invalid so values are never guessed from display text.
 */
function parseLegalBallsFromOvers(overs: string | undefined): number | null {
  if (!overs) return null;
  const trimmed = overs.trim();
  const match = /^(\d+)(?:\.([0-5]))?$/.exec(trimmed);
  if (!match) return null;
  const completedOvers = Number(match[1]);
  const ballsInCurrentOver = match[2] ? Number(match[2]) : 0;
  return completedOvers * 6 + ballsInCurrentOver;
}

function computeChaseContext(
  match: Match,
  currentInnings: InningsDetail | null,
): MatchContextChase {
  const target = typeof match.target === 'number' ? match.target : null;
  const requiredRunRate = match.requiredRunRate ?? null;

  if (match.status !== 'live' || target === null) {
    return {
      target,
      requiredRunRate,
      ballsRemaining: null,
      ballsRemainingSourceNote:
        target === null
          ? 'Not a chase target fixture or target unavailable.'
          : 'Match is not currently live.',
    };
  }

  const maxOvers = LIMITED_OVERS_MAX_OVERS[match.format];
  if (!maxOvers) {
    return {
      target,
      requiredRunRate,
      ballsRemaining: null,
      ballsRemainingSourceNote:
        'Test format does not use a fixed limited-overs ball cap.',
    };
  }

  const oversStr = currentInnings?.overs ?? match.innings[match.innings.length - 1]?.overs;
  const bowledBalls = parseLegalBallsFromOvers(oversStr);
  if (bowledBalls === null) {
    return {
      target,
      requiredRunRate,
      ballsRemaining: null,
      ballsRemainingSourceNote:
        'Could not validate overs format for balls-remaining calculation.',
    };
  }

  const maxBalls = maxOvers * 6;
  const remaining = Math.max(0, maxBalls - bowledBalls);
  return {
    target,
    requiredRunRate,
    ballsRemaining: remaining,
    ballsRemainingSourceNote: `Calculated from validated ${match.format} cap (${maxBalls} balls) minus ${oversStr} overs.`,
  };
}

export function detectDatasetSource(
  match: Match,
  centreData: MatchCentreData | null | undefined,
): MatchDatasetSourceType {
  if (!centreData) return 'match-summary-only';
  if (centreData.inningsDetails.length === 0) return 'synthetic-summary';

  const hasSyntheticIds = centreData.inningsDetails.some((inn) =>
    inn.batters.some((b) => b.id.startsWith(`${match.id}-inn`)),
  );
  return hasSyntheticIds ? 'synthetic-summary' : 'authored-sample';
}

export function detectDiscrepancies(
  match: Match,
  centreData: MatchCentreData | null | undefined,
): string[] {
  const discrepancies: string[] = [];
  if (!centreData) {
    discrepancies.push('Detailed MatchCentreData is unavailable for this match.');
    return discrepancies;
  }

  if (match.innings.length !== centreData.inningsDetails.length) {
    discrepancies.push(
      `Summary match.innings count (${match.innings.length}) differs from centreData.inningsDetails count (${centreData.inningsDetails.length}).`,
    );
  }

  const sharedCount = Math.min(match.innings.length, centreData.inningsDetails.length);
  for (let i = 0; i < sharedCount; i += 1) {
    const sumInn = match.innings[i];
    const detInn = centreData.inningsDetails[i];
    if (
      sumInn.teamId !== detInn.battingTeamId ||
      sumInn.runs !== detInn.runs ||
      sumInn.wickets !== detInn.wickets ||
      sumInn.overs !== detInn.overs
    ) {
      discrepancies.push(
        `Innings ${i + 1} summary (${sumInn.teamId} ${sumInn.runs}/${sumInn.wickets} in ${sumInn.overs} ov) does not match detailed scorecard (${detInn.battingTeamId} ${detInn.runs}/${detInn.wickets} in ${detInn.overs} ov).`,
      );
    }
  }

  for (const inn of centreData.inningsDetails) {
    const batterSum = inn.batters.reduce((sum, b) => sum + b.runs, 0) + inn.extras.total;
    if (batterSum !== inn.runs) {
      discrepancies.push(
        `${inn.label}: sum of batter runs + extras (${batterSum}) differs from innings total (${inn.runs}).`,
      );
    }

    if (inn.partnerships.length > 0) {
      const partnershipSum = inn.partnerships.reduce((sum, p) => sum + p.totalRuns, 0);
      if (partnershipSum !== inn.runs) {
        discrepancies.push(
          `${inn.label}: sum of partnership runs (${partnershipSum}) differs from innings total (${inn.runs}).`,
        );
      }
    }

    const overSeries = centreData.overSeriesByInnings[inn.id];
    const [wholeStr, remStr] = inn.overs.split('.');
    const wholeOvers = Number(wholeStr) || 0;
    const remBalls = Number(remStr) || 0;
    const startedOvers = wholeOvers + (remBalls > 0 ? 1 : 0);
    if (overSeries && startedOvers > 0 && overSeries.length !== startedOvers) {
      discrepancies.push(
        `${inn.label}: overSeriesByInnings includes ${overSeries.length} sample overs out of ${inn.overs} bowled overs.`,
      );
    }
  }

  return discrepancies;
}

function mapInnings(
  inn: InningsDetail,
  teamsById: Record<string, Team>,
): MatchContextInnings {
  return {
    id: inn.id,
    inningsNumber: inn.inningsNumber,
    label: inn.label,
    battingTeam: resolveTeam(inn.battingTeamId, teamsById),
    bowlingTeam: resolveTeam(inn.bowlingTeamId, teamsById),
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    isBatting: Boolean(inn.isBatting),
    declared: Boolean(inn.declared),
    battingScorecard: inn.batters.map((b) => ({
      name: b.name,
      battingPosition: b.battingPosition,
      playerRole: b.playerRole,
      battingHand: b.battingHand,
      roleTag: b.roleTag ?? null,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: b.strikeRate,
      dismissal: b.dismissal,
      isOut: b.isOut,
      isAtCrease: Boolean(b.isAtCrease),
    })),
    bowlingScorecard: inn.bowlers.map((bw) => ({
      name: bw.name,
      overs: bw.overs,
      maidens: bw.maidens,
      runs: bw.runs,
      wickets: bw.wickets,
      economy: bw.economy,
      isBowling: Boolean(bw.isBowling),
    })),
    extras: { ...inn.extras },
    fallOfWickets: inn.fallOfWickets.map((f) => ({ ...f })),
    partnerships: inn.partnerships.map((p) => ({ ...p })),
    didNotBat: [...inn.didNotBat],
  };
}

function buildCommentaryContext(
  centreData: MatchCentreData | null | undefined,
  annotated: MatchCentreCanonicalNotation,
): MatchContextCommentary {
  if (!centreData || centreData.overCommentary.length === 0) {
    return {
      availability: 'none',
      totalSampleOversIncluded: 0,
      note: 'No ball-by-ball commentary overs are available for this match.',
      overs: [],
    };
  }

  const sortedOvers = [...centreData.overCommentary].sort(
    (a, b) => a.overNumber - b.overNumber,
  );

  return {
    availability: 'partial-sample',
    totalSampleOversIncluded: sortedOvers.length,
    note: `Partial sample commentary only (${sortedOvers.length} over group(s)); does not represent every delivery bowled in the match. Delivery labels also carry canonicalBallNumber aligned with innings completed overs.`,
    overs: sortedOvers.map((group) => ({
      ...group,
      deliveries: group.deliveries.map((d) => {
        const can = annotated.byDeliveryId[d.id];
        return can
          ? {
              ...d,
              canonicalBallNumber: can.canonicalBallLabel,
              overInProgressNumber: can.overInProgressNumber,
            }
          : { ...d };
      }),
    })),
  };
}

/**
 * Builds a structured, JSON-serializable MatchContext from match summary,
 * MatchCentreData, and teams lookup for downstream AI prompt generation.
 */
export function buildMatchContext(
  match: Match,
  centreData: MatchCentreData | null | undefined,
  teamsById: Record<string, Team>,
  options: BuildMatchContextOptions = {},
): MatchContext {
  const safeTeamsById = teamsById ?? {};
  const homeTeam = resolveTeam(match.homeTeamId, safeTeamsById);
  const awayTeam = resolveTeam(match.awayTeamId, safeTeamsById);

  const rawInnings = centreData?.inningsDetails ?? [];
  const currentInningsDetail =
    rawInnings.find((inn) => inn.isBatting) ??
    rawInnings[rawInnings.length - 1] ??
    null;

  const canonicalAnnotation = annotateMatchCentreCommentary(centreData);
  const innings = rawInnings.map((inn) => mapInnings(inn, safeTeamsById));
  const commentary = buildCommentaryContext(centreData, canonicalAnnotation);
  const chase = computeChaseContext(match, currentInningsDetail);

  const explanationMode = options.explanationMode ?? 'simple';
  const matchIntelligence = centreData
    ? defaultMatchExplanationProvider.generateExplanation(
        { match, centreData, teamsById: safeTeamsById },
        explanationMode,
      )
    : null;

  const datasetSource = detectDatasetSource(match, centreData);
  const discrepancies = [
    ...detectDiscrepancies(match, centreData),
    ...canonicalAnnotation.allNotationWarnings,
  ];
  const shotMapCount = centreData?.shotMapEvents.length ?? 0;

  const hasSummaryScorecardConflict = discrepancies.some(
    (d) =>
      d.includes('Summary match.innings count') ||
      d.includes('does not match detailed scorecard') ||
      d.includes('differs from innings total'),
  );

  return {
    matchId: match.id,
    series: match.series,
    format: match.format,
    status: match.status,
    venue: match.venue,
    city: match.city,
    displayDate: match.displayDate,
    displayTime: match.displayTime,
    statusText: match.statusText,
    toss: match.toss ?? null,
    teams: {
      home: homeTeam,
      away: awayTeam,
    },
    chase,
    currentInningsId: currentInningsDetail?.id ?? null,
    currentInningsLabel: currentInningsDetail?.label ?? null,
    innings,
    matchSummaryInnings: match.innings.map((inn) => ({ ...inn })),
    commentary,
    matchIntelligence,
    pitchNote: centreData?.pitchNote ?? null,
    weatherNote: centreData?.weatherNote ?? null,
    dataQuality: {
      datasetSource,
      isSimulatedData: true,
      hasSummaryScorecardConflict,
      discrepancies,
      shotMapStatus: shotMapCount > 0 ? 'simulated-reconciled' : 'none',
      shotMapDeliveryCount: shotMapCount,
      shotMapNote:
        shotMapCount > 0
          ? `${shotMapCount} simulated ShotMapEvent trajectories reconciled to batting scorecards; not verified historical ball-tracking data.`
          : 'No ShotMapEvent trajectories generated for this match.',
    },
  };
}
