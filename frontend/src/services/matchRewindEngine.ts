import type {
  InningsDetail,
  Match,
  MatchCentreData,
  MatchFormat,
  MatchRewindBatterHighlight,
  MatchRewindBowlerHighlight,
  MatchRewindConfidence,
  MatchRewindDataQuality,
  MatchRewindHighlights,
  MatchRewindInningsSummary,
  MatchRewindMoment,
  MatchRewindMomentumShift,
  MatchRewindNotableContribution,
  MatchRewindPartnershipHighlight,
  MatchRewindProvenance,
  MatchRewindReport,
  MatchRewindSummary,
  MatchRewindTimeline,
  OverRunPoint,
  Team,
} from '../types/cricket';
import {
  annotateMatchCentreCommentary,
  formatBallsToOvers,
  parseOversToBalls,
  type CanonicalCommentaryDelivery,
} from './cricketNotation';
import {
  detectDatasetSource,
  detectDiscrepancies,
} from './matchContextBuilder';
import {
  scoreBatterImpact,
  scoreBowlerImpact,
} from './matchIntelligence';

interface PhaseBandSpec {
  id: string;
  label: string;
  startOver: number;
  endOver: number;
}

function getFormatPhaseBands(
  format: MatchFormat,
  maxAvailableOver: number,
): PhaseBandSpec[] {
  if (format === 'T20' || format === 'T20I') {
    return [
      { id: 'pp', label: 'Powerplay (Overs 1–6)', startOver: 1, endOver: 6 },
      { id: 'mid', label: 'Middle Overs (Overs 7–15)', startOver: 7, endOver: 15 },
      { id: 'death', label: 'Death Overs (Overs 16–20)', startOver: 16, endOver: 20 },
    ];
  }
  if (format === 'ODI') {
    return [
      { id: 'pp1', label: 'Powerplay 1 (Overs 1–10)', startOver: 1, endOver: 10 },
      { id: 'mid', label: 'Middle Overs (Overs 11–40)', startOver: 11, endOver: 40 },
      { id: 'death', label: 'Death Overs (Overs 41–50)', startOver: 41, endOver: 50 },
    ];
  }
  const bands: PhaseBandSpec[] = [];
  const step = 10;
  for (let s = 1; s <= maxAvailableOver; s += step) {
    const e = Math.min(maxAvailableOver, s + step - 1);
    bands.push({
      id: `blk-${s}-${e}`,
      label: `Opening Block (Overs ${s}–${e})`.replace(
        'Opening Block',
        s === 1 ? 'New-Ball Phase' : 'Consolidation Phase',
      ),
      startOver: s,
      endOver: e,
    });
  }
  return bands;
}

function resolveTeamMeta(
  teamId: string,
  teamsById?: Record<string, Team>,
): { name: string; shortName: string } {
  const team = teamsById?.[teamId];
  return {
    name: team?.name ?? teamId.toUpperCase(),
    shortName: team?.shortName ?? teamId.toUpperCase(),
  };
}

function extractMarginFromStatus(statusText: string): string | null {
  const wonByMatch = /\bwon by ([^()]+(?:\([^)]+\))?)/i.exec(statusText);
  if (wonByMatch) return wonByMatch[1].trim();
  if (/tied|draw|no result|abandoned/i.test(statusText)) {
    return statusText.trim();
  }
  return null;
}

function inferWinnerTeamId(
  match: Match,
  inningsSummaries: MatchRewindInningsSummary[],
  teamsById?: Record<string, Team>,
): string | null {
  if (match.status !== 'completed') return null;

  const homeName = resolveTeamMeta(match.homeTeamId, teamsById).name.toLowerCase();
  const awayName = resolveTeamMeta(match.awayTeamId, teamsById).name.toLowerCase();
  const statusLower = match.statusText.toLowerCase();

  if (statusLower.includes(`${homeName} won`)) return match.homeTeamId;
  if (statusLower.includes(`${awayName} won`)) return match.awayTeamId;

  if (inningsSummaries.length === 2) {
    const [first, second] = inningsSummaries;
    if (second.runs > first.runs) return second.battingTeamId;
    if (first.runs > second.runs) return first.battingTeamId;
  }
  if (inningsSummaries.length === 4) {
    const totals = new Map<string, number>();
    inningsSummaries.forEach((inn) => {
      totals.set(
        inn.battingTeamId,
        (totals.get(inn.battingTeamId) ?? 0) + inn.runs,
      );
    });
    const homeTot = totals.get(match.homeTeamId) ?? 0;
    const awayTot = totals.get(match.awayTeamId) ?? 0;
    if (homeTot > awayTot) return match.homeTeamId;
    if (awayTot > homeTot) return match.awayTeamId;
  }

  return null;
}

function buildInningsSummaries(
  match: Match,
  centreData: MatchCentreData | null | undefined,
  teamsById?: Record<string, Team>,
): MatchRewindInningsSummary[] {
  const details = centreData?.inningsDetails ?? [];

  if (details.length > 0) {
    const teamTotals = new Map<string, number>();
    return details.map((inn, idx) => {
      const prevTeamTotal = teamTotals.get(inn.battingTeamId) ?? 0;
      const ownTotal = prevTeamTotal + inn.runs;
      const oppTotal = teamTotals.get(inn.bowlingTeamId) ?? 0;
      teamTotals.set(inn.battingTeamId, ownTotal);

      let targetSet: number | undefined;
      if (match.format !== 'TEST' && idx === 1) {
        targetSet = match.target ?? oppTotal + 1;
      } else if (match.format === 'TEST' && idx === 3) {
        targetSet = Math.max(1, oppTotal - prevTeamTotal + 1);
      }

      let chaseOutcome: MatchRewindInningsSummary['chaseOutcome'] = 'first-innings';
      if (targetSet !== undefined) {
        if (inn.runs >= targetSet) {
          chaseOutcome = 'chased';
        } else if (inn.isBatting && match.status === 'live') {
          chaseOutcome = 'in-progress';
        } else {
          chaseOutcome = 'fell-short';
        }
      } else if (idx > 0 && inn.isBatting && match.status === 'live') {
        chaseOutcome = 'in-progress';
      }

      return {
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        label: inn.label,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        runs: inn.runs,
        wickets: inn.wickets,
        overs: inn.overs,
        runRate: inn.runRate,
        declared: Boolean(inn.declared),
        cumulativeLeadAfterInnings:
          idx > 0 ? ownTotal - oppTotal : undefined,
        targetSet,
        chaseOutcome,
      };
    });
  }

  // Fallback safely to Match.innings summaries when detailed scorecards are missing
  return match.innings.map((inn, idx) => {
    const oppId =
      inn.teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
    const teamMeta = resolveTeamMeta(inn.teamId, teamsById);
    const targetSet =
      match.format !== 'TEST' && idx === 1
        ? match.target ?? match.innings[0].runs + 1
        : undefined;
    let chaseOutcome: MatchRewindInningsSummary['chaseOutcome'] =
      idx === 0 ? 'first-innings' : 'in-progress';
    if (targetSet !== undefined) {
      chaseOutcome =
        inn.runs >= targetSet
          ? 'chased'
          : inn.isBatting && match.status === 'live'
            ? 'in-progress'
            : 'fell-short';
    }

    return {
      inningsId: `${match.id}-summary-inn-${idx + 1}`,
      inningsNumber: idx + 1,
      label: `${teamMeta.name} Innings`,
      battingTeamId: inn.teamId,
      bowlingTeamId: oppId,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: inn.runRate ?? null,
      declared: Boolean(inn.declared),
      targetSet,
      chaseOutcome,
    };
  });
}

function buildDataQuality(
  match: Match,
  centreData: MatchCentreData | null | undefined,
  provenance: MatchRewindProvenance,
  canonicalWarnings: string[],
): MatchRewindDataQuality {
  const discrepancies = detectDiscrepancies(match, centreData);
  const conflicts = [...discrepancies];
  canonicalWarnings.forEach((w) => {
    if (!conflicts.includes(w)) conflicts.push(w);
  });

  if (!centreData) {
    return {
      provenance: 'match-summary-only',
      authoredOversCount: 0,
      authoredDeliveriesCount: 0,
      missingInningsCount: 0,
      missingCommentaryInningsIds: [],
      partialOversInningsIds: [],
      hasSyntheticScorecards: false,
      hasSyntheticDeliveries: false,
      hasIncompleteDeliverySequence: true,
      conflicts,
      limitations: [
        'Detailed MatchCentreData is unavailable; rewind summary relies strictly on match summary metadata.',
      ],
      unsupportedClaims: [
        'Individual batter scores, bowler figures, partnerships, and ball-by-ball chronology cannot be stated without detailed scorecards.',
      ],
    };
  }

  const innings = centreData.inningsDetails;
  const missingInningsCount = Math.max(
    0,
    match.innings.length - innings.length,
  );
  const missingCommentaryInningsIds: string[] = [];
  const partialOversInningsIds: string[] = [];
  let totalStartedOvers = 0;

  innings.forEach((inn) => {
    const balls = parseOversToBalls(inn.overs);
    const startedOvers = Math.ceil(balls / 6);
    totalStartedOvers += startedOvers;

    const commGroups = centreData.overCommentary.filter(
      (g) => g.inningsId === inn.id,
    );
    if (commGroups.length === 0) {
      missingCommentaryInningsIds.push(inn.id);
    } else if (commGroups.length < startedOvers) {
      partialOversInningsIds.push(inn.id);
    }

    const overSeries = centreData.overSeriesByInnings[inn.id] ?? [];
    if (
      overSeries.length < startedOvers &&
      !partialOversInningsIds.includes(inn.id)
    ) {
      partialOversInningsIds.push(inn.id);
    }
  });

  const authoredOversCount = centreData.overCommentary.length;
  const authoredDeliveriesCount = centreData.overCommentary.reduce(
    (sum, grp) => sum + grp.deliveries.length,
    0,
  );
  const hasSyntheticScorecards = provenance === 'synthetic-summary';
  const hasSyntheticDeliveries =
    hasSyntheticScorecards && authoredDeliveriesCount > 0;
  const hasIncompleteDeliverySequence =
    totalStartedOvers === 0 || authoredOversCount < totalStartedOvers;

  const limitations: string[] = [];
  const unsupportedClaims: string[] = [];

  if (hasSyntheticScorecards) {
    limitations.push(
      'Scorecards and sample overs are summary-derived fixtures rather than official historical ball-by-ball records.',
    );
  }
  if (hasIncompleteDeliverySequence) {
    limitations.push(
      `Ball-by-ball commentary covers ${authoredOversCount} sample over group(s) (${authoredDeliveriesCount} deliveries) across ${totalStartedOvers} total innings overs started.`,
    );
    unsupportedClaims.push(
      'Exact ball-by-ball commentary for unauthored overs is omitted rather than fabricated.',
    );
  }
  if (partialOversInningsIds.length > 0) {
    limitations.push(
      `Over-by-over run progression is partial for ${partialOversInningsIds.length} innings; scoring phases are computed strictly over available sample overs.`,
    );
  }
  if (innings.some((inn) => inn.fallOfWickets.length > 0)) {
    unsupportedClaims.push(
      'Scorecard Fall-of-Wickets provide over.ball timing without asserting unrecorded legal-ball/extra provenance when delivery commentary is absent.',
    );
  }

  return {
    provenance,
    authoredOversCount,
    authoredDeliveriesCount,
    missingInningsCount,
    missingCommentaryInningsIds,
    partialOversInningsIds,
    hasSyntheticScorecards,
    hasSyntheticDeliveries,
    hasIncompleteDeliverySequence,
    conflicts,
    limitations,
    unsupportedClaims,
  };
}

function buildHighlights(
  match: Match,
  centreData: MatchCentreData | null | undefined,
  provenance: MatchRewindProvenance,
  teamsById?: Record<string, Team>,
): MatchRewindHighlights {
  if (!centreData || centreData.inningsDetails.length === 0) {
    return {
      bestBatting: null,
      bestBowling: null,
      importantPartnerships: [],
      notableContributions: [],
    };
  }

  const batterCandidates: {
    highlight: MatchRewindBatterHighlight;
    score: number;
  }[] = [];
  const bowlerCandidates: {
    highlight: MatchRewindBowlerHighlight;
    score: number;
  }[] = [];
  const partnerships: MatchRewindPartnershipHighlight[] = [];

  centreData.inningsDetails.forEach((inn) => {
    const teamShort = resolveTeamMeta(inn.battingTeamId, teamsById).shortName;
    inn.batters.forEach((b) => {
      const score = scoreBatterImpact(b, inn, match.format);
      const share =
        inn.runs > 0 ? Math.round((b.runs / inn.runs) * 100) : 0;
      batterCandidates.push({
        score,
        highlight: {
          name: b.name,
          teamId: inn.battingTeamId,
          inningsId: inn.id,
          runs: b.runs,
          balls: b.balls,
          fours: b.fours,
          sixes: b.sixes,
          strikeRate: b.strikeRate,
          isOut: b.isOut,
          dismissal: b.dismissal,
          impactScore: Number(score.toFixed(1)),
          reason: `${b.runs}${!b.isOut ? '*' : ''} (${b.balls}b, SR ${b.strikeRate}) supplied ${share}% of ${teamShort}'s ${inn.runs}/${inn.wickets}.`,
          sourceType: provenance,
        },
      });
    });

    inn.bowlers.forEach((bw) => {
      const score = scoreBowlerImpact(bw, inn, match.format);
      const bowlTeamShort = resolveTeamMeta(
        inn.bowlingTeamId,
        teamsById,
      ).shortName;
      bowlerCandidates.push({
        score,
        highlight: {
          name: bw.name,
          teamId: inn.bowlingTeamId,
          inningsId: inn.id,
          wickets: bw.wickets,
          runs: bw.runs,
          overs: bw.overs,
          maidens: bw.maidens,
          economy: bw.economy,
          impactScore: Number(score.toFixed(1)),
          reason: `${bw.wickets}/${bw.runs} (${bw.overs} ov, Econ ${bw.economy}) led ${bowlTeamShort}'s attack in ${inn.label}.`,
          sourceType: provenance,
        },
      });
    });

    const maxStandInInn = inn.partnerships.reduce(
      (mx, cur) => Math.max(mx, cur.totalRuns),
      0,
    );
    inn.partnerships.forEach((p) => {
      const sharePct =
        inn.runs > 0 ? Math.round((p.totalRuns / inn.runs) * 100) : null;
      const threshold = match.format === 'TEST' ? 45 : match.format === 'ODI' ? 45 : 32;
      if (
        p.totalRuns > 0 &&
        (p.totalRuns >= threshold ||
          p.isCurrent ||
          p.totalRuns === maxStandInInn)
      ) {
        partnerships.push({
          inningsId: inn.id,
          inningsLabel: inn.label,
          teamId: inn.battingTeamId,
          wicketNumber: p.wicketNumber,
          batterOne: p.batterOne,
          batterTwo: p.batterTwo,
          totalRuns: p.totalRuns,
          totalBalls: p.totalBalls,
          shareOfInningsPct: sharePct,
          reason: `${p.totalRuns} runs off ${p.totalBalls} balls for wicket #${p.wicketNumber}${sharePct !== null ? ` (${sharePct}% of innings total)` : ''}.`,
          sourceType: provenance,
        });
      }
    });
  });

  batterCandidates.sort(
    (a, b) => b.score - a.score || b.highlight.runs - a.highlight.runs,
  );
  bowlerCandidates.sort(
    (a, b) =>
      b.score - a.score ||
      b.highlight.wickets - a.highlight.wickets ||
      a.highlight.runs - b.highlight.runs,
  );
  partnerships.sort((a, b) => b.totalRuns - a.totalRuns);

  const bestBatting = batterCandidates[0]?.highlight ?? null;
  const bestBowling = bowlerCandidates[0]?.highlight ?? null;

  const notableContributions: MatchRewindNotableContribution[] = [];
  batterCandidates.slice(1, 3).forEach(({ highlight }) => {
    notableContributions.push({
      kind: 'batter',
      name: highlight.name,
      teamId: highlight.teamId,
      inningsId: highlight.inningsId,
      statLine: `${highlight.runs}${!highlight.isOut ? '*' : ''} (${highlight.balls}b)`,
      reason: highlight.reason,
      sourceType: provenance,
    });
  });
  bowlerCandidates.slice(1, 3).forEach(({ highlight }) => {
    notableContributions.push({
      kind: 'bowler',
      name: highlight.name,
      teamId: highlight.teamId,
      inningsId: highlight.inningsId,
      statLine: `${highlight.wickets}/${highlight.runs} (${highlight.overs} ov)`,
      reason: highlight.reason,
      sourceType: provenance,
    });
  });

  return {
    bestBatting,
    bestBowling,
    importantPartnerships: partnerships.slice(0, 4),
    notableContributions,
  };
}

function summarizeOverPoints(
  points: OverRunPoint[],
  inningsAvgRpo: number,
  format: MatchFormat,
  inn: InningsDetail,
  phaseSpec: PhaseBandSpec,
  confidence: MatchRewindConfidence,
  isSimulatedData: boolean,
  teamsById?: Record<string, Team>,
): MatchRewindMomentumShift | null {
  if (points.length === 0) return null;
  const runsInPhase = points.reduce((s, p) => s + p.runs, 0);
  const wicketsInPhase = points.reduce((s, p) => s + p.wickets, 0);
  const runRateInPhase = Number((runsInPhase / points.length).toFixed(2));
  const rateDelta = runRateInPhase - inningsAvgRpo;

  const batShort = resolveTeamMeta(inn.battingTeamId, teamsById).shortName;
  const bowlShort = resolveTeamMeta(inn.bowlingTeamId, teamsById).shortName;

  let direction: MatchRewindMomentumShift['direction'] = 'balance-shift';
  let teamBenefitingId = inn.battingTeamId;
  let title = `${phaseSpec.label}: Steady ${batShort} progression`;

  const highWicketCount = format === 'TEST' ? 3 : 2;
  if (wicketsInPhase >= highWicketCount && rateDelta <= 0.5) {
    direction = 'bowling-strike';
    teamBenefitingId = inn.bowlingTeamId;
    title = `${bowlShort} strike back in ${phaseSpec.label} (${wicketsInPhase} wkts)`;
  } else if (rateDelta >= (format === 'TEST' ? 0.6 : 1.2) || (format !== 'TEST' && phaseSpec.id === 'death' && runRateInPhase >= 10)) {
    direction = 'batting-surge';
    teamBenefitingId = inn.battingTeamId;
    title = `${batShort} accelerate in ${phaseSpec.label} (${runRateInPhase.toFixed(1)} RPO)`;
  } else if (rateDelta <= -(format === 'TEST' ? 0.6 : 1.2) || (wicketsInPhase >= 1 && runRateInPhase < inningsAvgRpo)) {
    direction = 'bowling-strike';
    teamBenefitingId = inn.bowlingTeamId;
    title = `${bowlShort} tighten control in ${phaseSpec.label}`;
  }

  const coveredStart = points[0].over;
  const coveredEnd = points[points.length - 1].over;
  const rangeStr =
    coveredStart === coveredEnd
      ? `Over ${coveredStart}`
      : `Overs ${coveredStart}–${coveredEnd}`;

  return {
    id: `mom-${inn.id}-${phaseSpec.id}`,
    inningsId: inn.id,
    inningsNumber: inn.inningsNumber,
    phaseLabel: phaseSpec.label,
    overRangeLabel: rangeStr,
    direction,
    teamBenefitingId,
    title,
    summary: `${batShort} scored ${runsInPhase} runs for ${wicketsInPhase} wicket(s) across ${points.length} sampled over(s) (${runRateInPhase.toFixed(2)} RPO vs innings ${inn.runRate} RPO).`,
    runRateInPhase,
    runsInPhase,
    wicketsInPhase,
    evidence: [
      `${runsInPhase} runs in ${points.length} over(s) (${rangeStr}) at ${runRateInPhase.toFixed(2)} RPO.`,
      `${wicketsInPhase} wicket(s) recorded across sampled phase.`,
    ],
    confidence,
    isSimulatedData,
  };
}

function mapCanonicalDeliveryOutcome(
  del: CanonicalCommentaryDelivery,
): NonNullable<MatchRewindMoment['outcome']> {
  if (!del.isLegalDelivery) {
    return del.extrasLabel?.toUpperCase() === 'NB' ? 'no-ball' : 'wide';
  }
  if (del.isWicket || del.outcome === 'W') return 'wicket';
  if (del.extrasLabel === 'LB') return 'leg-bye';
  if (del.outcome === '0') return 'dot';
  if (
    del.outcome === '1' ||
    del.outcome === '2' ||
    del.outcome === '3' ||
    del.outcome === '4' ||
    del.outcome === '6'
  ) {
    return del.outcome;
  }
  return 'dot';
}

export function buildMatchRewind(
  match: Match,
  matchCentreData?: MatchCentreData | null,
  teamsById?: Record<string, Team>,
): MatchRewindReport {
  const provenance: MatchRewindProvenance = detectDatasetSource(
    match,
    matchCentreData,
  );
  const canonicalNotation = annotateMatchCentreCommentary(matchCentreData);
  const dataQuality = buildDataQuality(
    match,
    matchCentreData,
    provenance,
    canonicalNotation.allNotationWarnings,
  );
  const inningsSummaries = buildInningsSummaries(
    match,
    matchCentreData,
    teamsById,
  );

  const isSimulatedData = provenance !== 'authored-sample';
  const commentaryEvidenceType = isSimulatedData
    ? 'synthetic-sample-delivery'
    : 'authored-delivery';
  const commentaryConfidence: MatchRewindConfidence = isSimulatedData
    ? 'synthetic-sample'
    : 'verified-authored';

  const allMoments: MatchRewindMoment[] = [];
  const momentumTimeline: MatchRewindMomentumShift[] = [];
  const inningsTimelines: MatchRewindTimeline[] = [];

  let chronologyCursor = 0;

  const details = matchCentreData?.inningsDetails ?? [];

  details.forEach((inn, innIdx) => {
    const innMoments: MatchRewindMoment[] = [];
    const innSummary = inningsSummaries[innIdx];
    const batShort = resolveTeamMeta(inn.battingTeamId, teamsById).shortName;
    const bowlShort = resolveTeamMeta(inn.bowlingTeamId, teamsById).shortName;
    const totalInningsBalls = parseOversToBalls(inn.overs);
    const inningsAvgRpo = Number(inn.runRate) || (match.format === 'TEST' ? 3.5 : 8);

    const innConfidence: MatchRewindConfidence = isSimulatedData
      ? 'synthetic-sample'
      : 'scorecard-derived';

    // Candidate 1: Verified scorecard Fall-of-Wicket moments (anchor overRangeLabel cleanly, NEVER invent exact delivery index when absent)
    inn.fallOfWickets.forEach((fow, fIdx) => {
      const sortBalls = parseOversToBalls(fow.over);
      const isLateStage =
        match.format !== 'TEST' &&
        innSummary.targetSet !== undefined &&
        sortBalls >= (match.format === 'ODI' ? 240 : 90);
      const tpScore =
        42 +
        (fow.wicketNumber >= 4 ? 10 : 4) +
        (isLateStage ? 18 : 0);

      innMoments.push({
        id: `rw-${match.id}-${inn.id}-fow-${fow.wicketNumber}`,
        chronologyIndex: sortBalls,
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        canonicalBallLabel: null,
        sourceBallLabel: null,
        overRangeLabel: `${fow.over} ov`,
        category: 'wicket',
        title: `${fow.batterName} falls (${fow.wicketNumber}-${fow.score})`,
        description: `${fow.batterName} dismissed in ${inn.label} at ${fow.over} overs with the score on ${fow.score}/${fow.wicketNumber}.`,
        significanceReason: isLateStage
          ? `Late-innings breakthrough in chase (${fow.over} ov) directly testing ${batShort}'s remaining batting depth.`
          : `Removed ${fow.batterName} at ${fow.score}/${fow.wicketNumber}, shifting immediate crease pressure onto the incoming pair.`,
        isTurningPointCandidate: tpScore >= 52,
        turningPointScore: tpScore,
        teamInvolvedId: inn.bowlingTeamId,
        playersInvolved: [fow.batterName],
        scoreAfter: `${batShort} ${fow.score}/${fow.wicketNumber}`,
        wicketsAssociated: 1,
        sourceType: provenance,
        evidenceType: 'scorecard-fow',
        confidence: innConfidence,
        isSimulatedData,
      });

      // Detect tight wicket clusters (2+ wickets within 25 runs / <= 4 overs)
      if (fIdx > 0) {
        const prevFow = inn.fallOfWickets[fIdx - 1];
        const runGap = fow.score - prevFow.score;
        const ballGap = parseOversToBalls(fow.over) - parseOversToBalls(prevFow.over);
        if (runGap <= 25 && ballGap <= 24) {
          const clusterScore =
            74 +
            Math.max(0, 25 - runGap) * 0.6 +
            (innSummary.targetSet !== undefined ? 12 : 0);
          innMoments.push({
            id: `rw-${match.id}-${inn.id}-cluster-${prevFow.wicketNumber}-${fow.wicketNumber}`,
            chronologyIndex: sortBalls + 0.05,
            inningsId: inn.id,
            inningsNumber: inn.inningsNumber,
            battingTeamId: inn.battingTeamId,
            bowlingTeamId: inn.bowlingTeamId,
            canonicalBallLabel: null,
            sourceBallLabel: null,
            overRangeLabel: `${prevFow.over}–${fow.over} ov`,
            category: 'wicket-cluster',
            title: `Double strike in ${bowlShort}'s favour (${prevFow.over}–${fow.over} ov)`,
            description: `${batShort} lost ${prevFow.batterName} and ${fow.batterName} within ${runGap} runs between ${prevFow.over} and ${fow.over} overs (${prevFow.score}/${prevFow.wicketNumber} to ${fow.score}/${fow.wicketNumber}).`,
            significanceReason: `Quick cluster of 2 wickets for ${runGap} runs swung control toward ${bowlShort} and disrupted ${batShort}'s scoring rhythm.`,
            isTurningPointCandidate: true,
            turningPointScore: Number(clusterScore.toFixed(1)),
            teamInvolvedId: inn.bowlingTeamId,
            playersInvolved: [prevFow.batterName, fow.batterName],
            scoreBefore: `${batShort} ${prevFow.score}/${prevFow.wicketNumber}`,
            scoreAfter: `${batShort} ${fow.score}/${fow.wicketNumber}`,
            runsAssociated: runGap,
            wicketsAssociated: 2,
            sourceType: provenance,
            evidenceType: 'scorecard-fow',
            confidence: innConfidence,
            isSimulatedData,
          });
        }
      }
    });

    // Candidate 2: Partnerships anchored cleanly at their approximate completion/active point
    let cumulativePartBalls = 0;
    inn.partnerships.forEach((part) => {
      cumulativePartBalls += part.totalBalls;
      const matchingFow = inn.fallOfWickets.find(
        (f) => f.wicketNumber === part.wicketNumber,
      );
      const anchorBalls = matchingFow
        ? parseOversToBalls(matchingFow.over)
        : Math.min(totalInningsBalls, cumulativePartBalls);
      const anchorRange = matchingFow
        ? `Up to ${matchingFow.over} ov`
        : `${inn.overs} ov (stand)`;
      const sharePct =
        inn.runs > 0 ? Math.round((part.totalRuns / inn.runs) * 100) : 0;
      const minWorth = match.format === 'TEST' ? 40 : match.format === 'ODI' ? 45 : 30;
      const isBiggestInInnings =
        inn.partnerships.every((other) => other.totalRuns <= part.totalRuns);

      if (part.totalRuns >= minWorth || isBiggestInInnings) {
        const standScore =
          45 +
          Math.min(35, part.totalRuns * 0.45) +
          (part.wicketNumber >= 5 ? 10 : 0) +
          (innSummary.chaseOutcome === 'chased' ? 10 : 0);
        innMoments.push({
          id: `rw-${match.id}-${inn.id}-part-${part.wicketNumber}`,
          chronologyIndex: Math.max(0.5, anchorBalls - 0.1),
          inningsId: inn.id,
          inningsNumber: inn.inningsNumber,
          battingTeamId: inn.battingTeamId,
          bowlingTeamId: inn.bowlingTeamId,
          canonicalBallLabel: null,
          sourceBallLabel: null,
          overRangeLabel: anchorRange,
          category: 'partnership',
          title: `${part.batterOne} & ${part.batterTwo} add ${part.totalRuns}`,
          description: `${part.totalRuns}-run stand off ${part.totalBalls} balls for wicket #${part.wicketNumber} (${part.batterOne} ${part.batterOneRuns} (${part.batterOneBalls}), ${part.batterTwo} ${part.batterTwoRuns} (${part.batterTwoBalls})).`,
          significanceReason: `Supplied ${sharePct}% of ${batShort}'s ${inn.runs}/${inn.wickets} total, ${part.wicketNumber >= 4 ? 'rebuilding/stabilizing' : 'anchoring'} the innings platform.`,
          isTurningPointCandidate: standScore >= 64,
          turningPointScore: Number(standScore.toFixed(1)),
          teamInvolvedId: inn.battingTeamId,
          playersInvolved: [part.batterOne, part.batterTwo],
          runsAssociated: part.totalRuns,
          sourceType: provenance,
          evidenceType: 'scorecard-partnership',
          confidence: innConfidence,
          isSimulatedData,
        });
      }
    });

    // Candidate 3: Annotated ball-by-ball commentary events (canonical + raw source preserved separately)
    const innCommentary = canonicalNotation.byInningsId[inn.id];
    if (innCommentary) {
      let consecutiveCommWickets = 0;
      innCommentary.overs.forEach((overGrp) => {
        overGrp.deliveries.forEach((del) => {
          const isWicket = Boolean(del.isWicket || del.outcome === 'W');
          const isSix = del.outcome === '6' && del.isLegalDelivery;
          const isFour = Boolean(del.isBoundary && del.outcome === '4');
          consecutiveCommWickets = isWicket ? consecutiveCommWickets + 1 : 0;

          if (!isWicket && !isSix && !isFour) return;

          const baseScore = isWicket ? 68 : isSix ? 56 : 38;
          const chaseLeverage =
            innSummary.targetSet !== undefined && del.overInProgressNumber >= 16
              ? 16
              : 0;
          const tpScore = baseScore + chaseLeverage + (consecutiveCommWickets >= 2 ? 14 : 0);

          const category: MatchRewindMoment['category'] = isWicket
            ? 'wicket'
            : isSix
              ? 'six'
              : 'boundary';
          const titlePrefix = isWicket
            ? `WICKET (${del.canonicalBallLabel})`
            : isSix
              ? `SIX (${del.canonicalBallLabel})`
              : `FOUR (${del.canonicalBallLabel})`;

          innMoments.push({
            id: `rw-${match.id}-${inn.id}-del-${del.id}`,
            chronologyIndex: del.legalBallsAfter + (del.isLegalDelivery ? 0 : 0.01),
            inningsId: inn.id,
            inningsNumber: inn.inningsNumber,
            battingTeamId: inn.battingTeamId,
            bowlingTeamId: inn.bowlingTeamId,
            canonicalBallLabel: del.canonicalBallLabel,
            sourceBallLabel: del.ballNumber,
            overRangeLabel: `${overGrp.canonicalRangeLabel} ov`,
            sourceEventId: del.id,
            oversAfterDelivery: del.oversAfterDelivery,
            overInProgressNumber: del.overInProgressNumber,
            isLegalDelivery: del.isLegalDelivery,
            outcome: mapCanonicalDeliveryOutcome(del),
            category,
            title: `${titlePrefix}: ${del.batter} vs ${del.bowler}`,
            description: del.text,
            significanceReason: isWicket
              ? `${del.bowler} broke through against ${del.batter} at ${del.canonicalBallLabel}${innSummary.targetSet ? ' during a pivotal phase of the chase' : ''}.`
              : `${del.batter} took ${del.runs} off ${del.bowler} at ${del.canonicalBallLabel}, applying boundary pressure on ${bowlShort}.`,
            isTurningPointCandidate: tpScore >= 60,
            turningPointScore: tpScore,
            teamInvolvedId: isWicket ? inn.bowlingTeamId : inn.battingTeamId,
            playersInvolved: [del.batter, del.bowler],
            runsAssociated: isWicket ? 0 : del.runs,
            wicketsAssociated: isWicket ? 1 : 0,
            sourceType: provenance,
            evidenceType: commentaryEvidenceType,
            confidence: commentaryConfidence,
            isSimulatedData,
          });
        });
      });
    }

    // Candidate 4: Over-series phase analysis (T20 Powerplay/Middle/Death, ODI phases, Test blocks)
    const series = matchCentreData?.overSeriesByInnings[inn.id] ?? [];
    if (series.length > 0) {
      const maxOv = series[series.length - 1].over;
      const bands = getFormatPhaseBands(match.format, maxOv);
      bands.forEach((band) => {
        const pts = series.filter(
          (p) => p.over >= band.startOver && p.over <= band.endOver,
        );
        const shift = summarizeOverPoints(
          pts,
          inningsAvgRpo,
          match.format,
          inn,
          band,
          innConfidence,
          isSimulatedData,
          teamsById,
        );
        if (!shift) return;
        momentumTimeline.push(shift);

        if (shift.direction === 'batting-surge' || shift.direction === 'bowling-strike') {
          const isLateDeath =
            match.format !== 'TEST' &&
            (band.id === 'death' || (pts[pts.length - 1]?.over ?? 0) >= 16);
          const surgeScore =
            58 +
            (shift.wicketsInPhase ?? 0) * 6 +
            (isLateDeath ? 16 : 0) +
            ((shift.runRateInPhase ?? 0) >= 10 ? 10 : 0);
          innMoments.push({
            id: `rw-${match.id}-${inn.id}-phase-${band.id}`,
            chronologyIndex: (pts[pts.length - 1]?.over ?? band.endOver) * 6,
            inningsId: inn.id,
            inningsNumber: inn.inningsNumber,
            battingTeamId: inn.battingTeamId,
            bowlingTeamId: inn.bowlingTeamId,
            canonicalBallLabel: null,
            sourceBallLabel: null,
            overRangeLabel: shift.overRangeLabel,
            category:
              shift.direction === 'batting-surge'
                ? 'scoring-surge'
                : 'scoring-squeeze',
            title: shift.title,
            description: shift.summary,
            significanceReason:
              shift.direction === 'batting-surge'
                ? `Run rate lifted to ${shift.runRateInPhase?.toFixed(2)} RPO vs innings average ${inningsAvgRpo.toFixed(2)} RPO across ${shift.overRangeLabel}.`
                : `${bowlShort} restricted scoring (${shift.runRateInPhase?.toFixed(2)} RPO) and took ${shift.wicketsInPhase ?? 0} wicket(s) across ${shift.overRangeLabel}.`,
            isTurningPointCandidate: surgeScore >= 66,
            turningPointScore: surgeScore,
            teamInvolvedId: shift.teamBenefitingId,
            playersInvolved: [],
            runsAssociated: shift.runsInPhase ?? undefined,
            wicketsAssociated: shift.wicketsInPhase ?? undefined,
            sourceType: provenance,
            evidenceType: 'over-series-phase',
            confidence: innConfidence,
            isSimulatedData,
          });
        }
      });
    }

    // Candidate 5: Multi-innings Test lead swings & Chase deciders
    if (
      match.format === 'TEST' &&
      innIdx === 1 &&
      innSummary.cumulativeLeadAfterInnings !== undefined
    ) {
      const lead = innSummary.cumulativeLeadAfterInnings;
      const absLead = Math.abs(lead);
      const leaderTeamId = lead >= 0 ? inn.battingTeamId : inn.bowlingTeamId;
      const leaderShort = resolveTeamMeta(leaderTeamId, teamsById).shortName;
      const followOnNote =
        absLead >= 200
          ? details[2]?.battingTeamId === inn.battingTeamId
            ? ' Follow-on enforced.'
            : ' Exceeded the 200-run follow-on threshold.'
          : '';
      const leadMomentumTitle =
        absLead === 0
          ? '1st innings scores finish level'
          : `${leaderShort} take ${absLead}-run 1st-innings lead`;

      momentumTimeline.push({
        id: `mom-${inn.id}-lead-swing`,
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        phaseLabel: '1st-Innings Lead Comparison',
        overRangeLabel: `${inn.overs} ov`,
        direction: 'lead-swing',
        teamBenefitingId: leaderTeamId,
        title: leadMomentumTitle,
        summary: `At completion of ${inn.label} (${inn.runs}/${inn.wickets}), ${leaderShort} held a ${absLead}-run advantage.${followOnNote}`,
        runRateInPhase: Number(inn.runRate) || null,
        runsInPhase: inn.runs,
        wicketsInPhase: inn.wickets,
        evidence: [
          `${inningsSummaries[0].label}: ${inningsSummaries[0].runs}/${inningsSummaries[0].wickets}`,
          `${inn.label}: ${inn.runs}/${inn.wickets}`,
        ],
        confidence: innConfidence,
        isSimulatedData,
      });

      innMoments.push({
        id: `rw-${match.id}-${inn.id}-lead`,
        chronologyIndex: totalInningsBalls + 0.4,
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        canonicalBallLabel: null,
        sourceBallLabel: null,
        overRangeLabel: `After ${inn.overs} ov`,
        category: 'lead-change',
        title: leadMomentumTitle,
        description: `Completed ${inn.label} at ${inn.runs}/${inn.wickets}, establishing a ${absLead}-run first-innings position.${followOnNote}`,
        significanceReason: `A ${absLead}-run first-innings buffer shaped third-innings risk tolerance and fourth-innings target math.`,
        isTurningPointCandidate: absLead >= 15,
        turningPointScore: 62 + Math.min(25, absLead * 0.25),
        teamInvolvedId: leaderTeamId,
        playersInvolved: [],
        scoreAfter: `${batShort} ${inn.runs}/${inn.wickets}`,
        sourceType: provenance,
        evidenceType: 'innings-summary',
        confidence: innConfidence,
        isSimulatedData,
      });
    }

    if (innSummary.targetSet !== undefined && match.status === 'completed') {
      const wonChase = innSummary.chaseOutcome === 'chased';
      const deciderTeam = wonChase ? inn.battingTeamId : inn.bowlingTeamId;
      const deciderShort = resolveTeamMeta(deciderTeam, teamsById).shortName;
      const chaseDiff = innSummary.targetSet - 1 - inn.runs;
      const detail = wonChase
        ? `${batShort} reached ${inn.runs}/${inn.wickets} in ${inn.overs} overs to overhaul ${innSummary.targetSet}.`
        : `${bowlShort} defended ${innSummary.targetSet - 1}, bowling/holding ${batShort} to ${inn.runs}/${inn.wickets} in ${inn.overs} overs (${chaseDiff} runs short).`;

      momentumTimeline.push({
        id: `mom-${inn.id}-chase-result`,
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        phaseLabel:
          match.format === 'TEST'
            ? '4th-Innings Chase Climax'
            : 'Target Defense / Chase Outcome',
        overRangeLabel: `${inn.overs} ov`,
        direction: 'chase-turning',
        teamBenefitingId: deciderTeam,
        title: match.statusText || `${deciderShort} prevail in chase`,
        summary: detail,
        runRateInPhase: Number(inn.runRate) || null,
        runsInPhase: inn.runs,
        wicketsInPhase: inn.wickets,
        evidence: [
          `Target: ${innSummary.targetSet}`,
          `Final: ${batShort} ${inn.runs}/${inn.wickets} (${inn.overs} ov)`,
        ],
        confidence: innConfidence,
        isSimulatedData,
      });

      innMoments.push({
        id: `rw-${match.id}-${inn.id}-chase-outcome`,
        chronologyIndex: totalInningsBalls + 0.5,
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        canonicalBallLabel: null,
        sourceBallLabel: null,
        overRangeLabel: `${inn.overs} ov`,
        category: 'chase-turning-point',
        title: match.statusText || `${deciderShort} clinch chase`,
        description: detail,
        significanceReason: `Direct match-deciding innings resolution against target ${innSummary.targetSet} (${match.statusText}).`,
        isTurningPointCandidate: true,
        turningPointScore: 92,
        teamInvolvedId: deciderTeam,
        playersInvolved: [],
        scoreAfter: `${batShort} ${inn.runs}/${inn.wickets}`,
        runsAssociated: inn.runs,
        wicketsAssociated: inn.wickets,
        sourceType: provenance,
        evidenceType: 'innings-summary',
        confidence: innConfidence,
        isSimulatedData,
      });
    }

    innMoments.sort((a, b) => a.chronologyIndex - b.chronologyIndex || a.id.localeCompare(b.id));
    const indexedInnMoments = innMoments.map((m) => {
      const assigned = { ...m, chronologyIndex: chronologyCursor };
      chronologyCursor += 1;
      allMoments.push(assigned);
      return assigned;
    });

    const innLimits: string[] = [];
    if (dataQuality.missingCommentaryInningsIds.includes(inn.id)) {
      innLimits.push('No ball-by-ball commentary sample recorded for this innings.');
    } else if (dataQuality.partialOversInningsIds.includes(inn.id)) {
      innLimits.push('Only partial sample overs recorded; full delivery timeline unavailable.');
    }

    inningsTimelines.push({
      matchId: match.id,
      inningsId: inn.id,
      inningsNumber: inn.inningsNumber,
      label: inn.label,
      moments: indexedInnMoments,
      notationConvention: 'completed-overs.legal-ball-1-to-6',
      limitations: innLimits,
    });
  });

  // Fallback limited timeline summary when centreData or inningsDetails are absent
  if (details.length === 0 && inningsSummaries.length > 0) {
    inningsSummaries.forEach((innSum) => {
      const m: MatchRewindMoment = {
        id: `rw-${match.id}-${innSum.inningsId}-summary`,
        chronologyIndex: chronologyCursor++,
        inningsId: innSum.inningsId,
        inningsNumber: innSum.inningsNumber,
        battingTeamId: innSum.battingTeamId,
        bowlingTeamId: innSum.bowlingTeamId,
        canonicalBallLabel: null,
        sourceBallLabel: null,
        overRangeLabel: `${innSum.overs} ov`,
        category: 'innings-milestone',
        title: `${innSum.label}: ${innSum.runs}/${innSum.wickets} (${innSum.overs} ov)`,
        description: `${innSum.label} closed at ${innSum.runs}/${innSum.wickets} in ${innSum.overs} overs.`,
        significanceReason: 'Summary innings total available without detailed batter/bowler/delivery chronology.',
        isTurningPointCandidate: false,
        turningPointScore: 20,
        teamInvolvedId: innSum.battingTeamId,
        playersInvolved: [],
        scoreAfter: `${innSum.runs}/${innSum.wickets}`,
        sourceType: 'match-summary-only',
        evidenceType: 'innings-summary',
        confidence: 'summary-only',
        isSimulatedData: true,
      };
      allMoments.push(m);
    });
  }

  const turningPoints = allMoments
    .filter((m) => m.isTurningPointCandidate)
    .sort((a, b) => b.turningPointScore - a.turningPointScore || a.chronologyIndex - b.chronologyIndex)
    .slice(0, 4);

  const highlights = buildHighlights(match, matchCentreData, provenance, teamsById);

  const totalBallsAll = inningsSummaries.reduce(
    (sum, i) => sum + parseOversToBalls(i.overs),
    0,
  );
  const totalOversBowled =
    totalBallsAll > 0 ? formatBallsToOvers(totalBallsAll) : null;

  const homeMeta = resolveTeamMeta(match.homeTeamId, teamsById);
  const awayMeta = resolveTeamMeta(match.awayTeamId, teamsById);
  const winnerTeamId = inferWinnerTeamId(match, inningsSummaries, teamsById);
  const marginText = extractMarginFromStatus(match.statusText);

  const completenessLevel: MatchRewindSummary['completenessLevel'] = !matchCentreData || details.length === 0
    ? 'limited-summary'
    : provenance === 'authored-sample' && !dataQuality.hasIncompleteDeliverySequence
      ? 'detailed-authored'
      : provenance === 'authored-sample'
        ? 'hybrid-sample'
        : 'summary-derived';

  const topTurning = turningPoints[0];
  const storyHeadline =
    match.statusText || `${homeMeta.shortName} vs ${awayMeta.shortName} Rewind`;
  const storyOverviewParts: string[] = [];
  if (inningsSummaries.length > 0) {
    storyOverviewParts.push(
      inningsSummaries
        .map(
          (i) =>
            `${resolveTeamMeta(i.battingTeamId, teamsById).shortName} ${i.runs}/${i.wickets} (${i.overs} ov)`,
        )
        .join(' · '),
    );
  }
  if (topTurning) {
    storyOverviewParts.push(`Key inflection: ${topTurning.title}.`);
  }
  if (highlights.bestBatting) {
    storyOverviewParts.push(
      `Standout bat: ${highlights.bestBatting.name} ${highlights.bestBatting.runs}${highlights.bestBatting.isOut ? '' : '*'} (${highlights.bestBatting.balls}b).`,
    );
  }
  if (highlights.bestBowling) {
    storyOverviewParts.push(
      `Standout ball: ${highlights.bestBowling.name} ${highlights.bestBowling.wickets}/${highlights.bestBowling.runs} (${highlights.bestBowling.overs} ov).`,
    );
  }

  const summary: MatchRewindSummary = {
    matchId: match.id,
    teams: {
      homeId: match.homeTeamId,
      awayId: match.awayTeamId,
      homeName: homeMeta.name,
      awayName: awayMeta.name,
      homeShort: homeMeta.shortName,
      awayShort: awayMeta.shortName,
    },
    series: match.series,
    competition: match.series.split('·')[0]?.trim() || match.series,
    venue: match.venue,
    city: match.city,
    format: match.format,
    status: match.status,
    displayDate: match.displayDate,
    toss: match.toss ?? null,
    resultText: match.statusText,
    winnerTeamId,
    marginText,
    totalOversBowled,
    inningsSummaries,
    completenessLevel,
    provenance,
    storyHeadline,
    storyOverview: storyOverviewParts.join(' '),
  };

  return {
    matchId: match.id,
    deterministicKey: `${match.id}:${match.format}:${provenance}:${inningsSummaries.length}:${allMoments.length}`,
    summary,
    keyMoments: allMoments,
    turningPoints,
    highlights,
    momentumTimeline,
    inningsTimelines,
    dataQuality,
    isDeterministic: true,
    aiNarrativePending: true,
  };
}
