import type {
  BatterInnings,
  BowlerSpell,
  ExplanationMode,
  InningsDetail,
  MatchExplanationProvider,
  MatchIntelligenceContext,
  MatchIntelligenceInsight,
  Partnership,
} from '../types/cricket';

export function parseOversToDecimal(overs: string): number {
  const [wholeStr, ballsStr] = overs.split('.');
  const whole = Number(wholeStr) || 0;
  const balls = Number(ballsStr) || 0;
  return whole + balls / 6;
}

export function scoreBatterImpact(
  batter: BatterInnings,
  innings: InningsDetail,
  format: MatchIntelligenceContext['match']['format'],
): number {
  const sr = Number(batter.strikeRate) || 0;
  const innRr = Number(innings.runRate) || 4;
  const expectedSr = format === 'TEST' ? 52 : format === 'ODI' ? 88 : 132;
  const shareBonus = innings.runs > 0 ? (batter.runs / innings.runs) * 35 : 0;
  const notOutBonus = !batter.isOut && batter.runs >= 20 ? 10 : 0;
  const paceBonus = (sr - expectedSr) * (format === 'TEST' ? 0.12 : 0.18);
  const boundaryShare =
    batter.runs > 0 ? ((batter.fours * 4 + batter.sixes * 6) / batter.runs) * 8 : 0;
  const teamTempoFactor = innRr > 0 ? 1 : 0;
  return batter.runs + shareBonus + notOutBonus + paceBonus + boundaryShare + teamTempoFactor;
}

export function scoreBowlerImpact(
  bowler: BowlerSpell,
  innings: InningsDetail,
  format: MatchIntelligenceContext['match']['format'],
): number {
  const econ = Number(bowler.economy) || 6;
  const innRr = Number(innings.runRate) || (format === 'TEST' ? 3.5 : 8.5);
  const oversDec = parseOversToDecimal(bowler.overs);
  const econSaving = (innRr - econ) * Math.max(1, oversDec * 0.45);
  const maidenBonus = bowler.maidens * 2.5;
  return bowler.wickets * 18 + econSaving + maidenBonus;
}

function pickBestBatter(context: MatchIntelligenceContext): {
  batter: BatterInnings;
  innings: InningsDetail;
} | null {
  const candidates: { batter: BatterInnings; innings: InningsDetail; score: number }[] = [];
  context.centreData.inningsDetails.forEach((inn) => {
    inn.batters.forEach((b) => {
      candidates.push({
        batter: b,
        innings: inn,
        score: scoreBatterImpact(b, inn, context.match.format),
      });
    });
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ?? null;
}

function pickBestBowler(context: MatchIntelligenceContext): {
  bowler: BowlerSpell;
  innings: InningsDetail;
} | null {
  const candidates: { bowler: BowlerSpell; innings: InningsDetail; score: number }[] = [];
  context.centreData.inningsDetails.forEach((inn) => {
    inn.bowlers.forEach((bw) => {
      candidates.push({
        bowler: bw,
        innings: inn,
        score: scoreBowlerImpact(bw, inn, context.match.format),
      });
    });
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ?? null;
}

function pickBestPartnership(context: MatchIntelligenceContext): {
  partnership: Partnership;
  innings: InningsDetail;
} | null {
  const candidates: {
    partnership: Partnership;
    innings: InningsDetail;
    score: number;
  }[] = [];
  context.centreData.inningsDetails.forEach((inn) => {
    inn.partnerships.forEach((p) => {
      const activeBonus = p.isCurrent ? 6 : 0;
      candidates.push({
        partnership: p,
        innings: inn,
        score: p.totalRuns + activeBonus,
      });
    });
  });
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ?? null;
}

function findTurningPoint(
  context: MatchIntelligenceContext,
  mode: ExplanationMode,
): { headline: string; detail: string } {
  const { match, centreData, teamsById } = context;
  const activeInn =
    centreData.inningsDetails.find((i) => i.isBatting) ??
    centreData.inningsDetails[centreData.inningsDetails.length - 1];

  if (!activeInn) {
    return {
      headline: 'Opening Powerplay & Toss',
      detail:
        mode === 'simple'
          ? 'The match has not started yet. Winning the toss and the first few overs will set the early tone.'
          : 'Pre-match inflection point centers on toss selection and seam movement across the opening powerplay.',
    };
  }

  // Look for highest-scoring partnership or sharpest wicket cluster
  const bestStand = pickBestPartnership(context);
  const fows = activeInn.fallOfWickets;
  let tightCluster: { startOver: string; endOver: string; score: number; count: number } | null =
    null;

  for (let i = 0; i + 1 < fows.length; i += 1) {
    const gapRuns = fows[i + 1].score - fows[i].score;
    if (gapRuns <= 25) {
      tightCluster = {
        startOver: fows[i].over,
        endOver: fows[i + 1].over,
        score: fows[i + 1].score,
        count: 2,
      };
      break;
    }
  }

  const batTeam = teamsById[activeInn.battingTeamId]?.name ?? 'Batting side';

  if (match.status === 'completed' && bestStand) {
    return {
      headline: `${bestStand.partnership.totalRuns}-run stand swung momentum`,
      detail:
        mode === 'simple'
          ? `${bestStand.partnership.batterOne} and ${bestStand.partnership.batterTwo} added ${bestStand.partnership.totalRuns} runs together, taking pressure off their team at a key stage.`
          : `${bestStand.partnership.batterOne} (${bestStand.partnership.batterOneRuns} off ${bestStand.partnership.batterOneBalls}) and ${bestStand.partnership.batterTwo} (${bestStand.partnership.batterTwoRuns} off ${bestStand.partnership.batterTwoBalls}) shifted the scoring curve in ${bestStand.innings.label}, creating decisive separation.`,
    };
  }

  if (match.target && match.requiredRunRate) {
    const crr = Number(activeInn.runRate) || 0;
    const rrr = Number(match.requiredRunRate) || 0;
    if (rrr > crr + 0.3) {
      return {
        headline: 'Required rate climbing past current pace',
        detail:
          mode === 'simple'
            ? `${batTeam} need to score faster than they have so far (${rrr.toFixed(1)} runs per over needed vs ${crr.toFixed(1)} scored so far). Every dot ball builds pressure.`
            : `RRR (${match.requiredRunRate}) has moved ahead of CRR (${activeInn.runRate}) with ${10 - activeInn.wickets} wickets in hand, forcing boundary intent against death-overs pace.`,
      };
    }
    return {
      headline: `${batTeam} staying ahead of the chase rate`,
      detail:
        mode === 'simple'
          ? `${batTeam} have kept wickets in hand and are scoring faster (${crr.toFixed(1)} per over) than the target pace (${rrr.toFixed(1)} per over).`
          : `Scoring at ${activeInn.runRate} RPO against a required ${match.requiredRunRate} RPO keeps the chasing side ahead of par with ${10 - activeInn.wickets} wickets remaining.`,
    };
  }

  if (tightCluster) {
    return {
      headline: `Quick double-strike around ${tightCluster.endOver} overs`,
      detail:
        mode === 'simple'
          ? `Losing ${tightCluster.count} wickets quickly up to score ${tightCluster.score} put the bowlers back in charge before the current batters steadied things.`
          : `Two rapid dismissals between overs ${tightCluster.startOver} and ${tightCluster.endOver} compressed scoring momentum at ${activeInn.runs}/${activeInn.wickets}, elevating the value of the active stand.`,
    };
  }

  return {
    headline: match.worthItTag,
    detail:
      mode === 'simple'
        ? match.aiSnapshot
        : `${match.aiSnapshot} (${activeInn.label}: ${activeInn.runs}/${activeInn.wickets} at ${activeInn.runRate} RPO).`,
  };
}

function evaluateDominance(
  context: MatchIntelligenceContext,
  mode: ExplanationMode,
): { leaderName: string; headline: string; detail: string } {
  const { match, centreData, teamsById } = context;
  const home = teamsById[match.homeTeamId];
  const away = teamsById[match.awayTeamId];
  const innings = centreData.inningsDetails;

  if (innings.length === 0) {
    return {
      leaderName: 'Balanced Pre-Match',
      headline: 'Evenly matched before the first ball',
      detail:
        mode === 'simple'
          ? 'Both teams enter on level footing until the toss and opening overs reveal how the pitch behaves.'
          : 'No innings telemetry yet; venue history and squad balance keep pre-toss advantage neutral.',
    };
  }

  const latest = innings.find((i) => i.isBatting) ?? innings[innings.length - 1];
  const battingTeam = teamsById[latest.battingTeamId];
  const bowlingTeam = teamsById[latest.bowlingTeamId];

  if (match.status === 'completed') {
    const winnerText = match.statusText;
    const winner =
      home && winnerText.toLowerCase().includes(home.name.toLowerCase())
        ? home.name
        : away && winnerText.toLowerCase().includes(away.name.toLowerCase())
          ? away.name
          : battingTeam?.name ?? 'Winning side';

    return {
      leaderName: winner,
      headline: `${winner} closed out the contest`,
      detail:
        mode === 'simple'
          ? `${match.statusText}. Strong contributions with both bat and ball across key phases sealed the result.`
          : `${match.statusText}. Controlled scoring tempo and timely breakthroughs separated the two sides.`,
    };
  }

  if (match.target && match.requiredRunRate) {
    const crr = Number(latest.runRate) || 0;
    const rrr = Number(match.requiredRunRate) || 0;
    const wktsLeft = 10 - latest.wickets;

    if (crr >= rrr - 0.5 && wktsLeft >= 5) {
      return {
        leaderName: battingTeam?.name ?? 'Chasing Team',
        headline: `${battingTeam?.name} hold the upper hand`,
        detail:
          mode === 'simple'
            ? `${battingTeam?.name} have ${wktsLeft} wickets left and are keeping up with the required scoring speed (${crr.toFixed(1)} vs ${rrr.toFixed(1)} needed per over).`
            : `With ${wktsLeft} wickets in hand and CRR (${latest.runRate}) tracking close to RRR (${match.requiredRunRate}), batting depth favors the chasing side.`,
      };
    }

    return {
      leaderName: bowlingTeam?.name ?? 'Bowling Team',
      headline: `${bowlingTeam?.name} hold a slight edge`,
      detail:
        mode === 'simple'
          ? `${bowlingTeam?.name} have pushed the required scoring rate up to ${rrr.toFixed(1)} runs per over and taken ${latest.wickets} wickets.`
          : `Taking ${latest.wickets} wickets and lifting the required rate to ${match.requiredRunRate} forces high-risk strokeplay in the closing overs.`,
    };
  }

  // Test match / 1st-innings deficit comparison
  if (innings.length >= 2) {
    const first = innings[0];
    const deficit = first.runs - latest.runs;
    if (deficit > 90 && latest.wickets >= 5) {
      return {
        leaderName: bowlingTeam?.name ?? 'Bowling Side',
        headline: `${bowlingTeam?.name} slightly ahead on first-innings lead`,
        detail:
          mode === 'simple'
            ? `${bowlingTeam?.name} still lead by ${deficit} runs and have taken ${latest.wickets} wickets, though a solid batting stand can erase that lead.`
            : `Trailing by ${deficit} runs with ${10 - latest.wickets} wickets left keeps ${bowlingTeam?.name} ahead on paper, though the active partnership is eating into the deficit.`,
      };
    }
    return {
      leaderName: 'Contested Balance',
      headline: 'In the balance — crucial session ahead',
      detail:
        mode === 'simple'
          ? `${battingTeam?.name} are ${deficit > 0 ? `${deficit} runs behind` : `${Math.abs(deficit)} runs ahead`} with ${10 - latest.wickets} wickets left, so the next hour could swing the game either way.`
          : `A ${Math.abs(deficit)}-run margin with ${10 - latest.wickets} wickets remaining leaves both sides live; the upcoming new-ball spell is decisive.`,
    };
  }

  return {
    leaderName: battingTeam?.name ?? 'Batting Side',
    headline: `${battingTeam?.name} setting the pace`,
    detail:
      mode === 'simple'
        ? `${battingTeam?.name} have scored ${latest.runs} for ${latest.wickets} wickets at ${latest.runRate} runs per over.`
        : `Scoring at ${latest.runRate} RPO with ${10 - latest.wickets} wickets in hand gives the batting side a platform to accelerate.`,
  };
}

export class RuleBasedMatchExplanationProvider implements MatchExplanationProvider {
  readonly id = 'rule-based-v1';
  readonly displayName = 'Rule-Based Context Engine (LLM-Ready Interface)';

  generateExplanation(
    context: MatchIntelligenceContext,
    mode: ExplanationMode,
  ): MatchIntelligenceInsight {
    const { match, centreData, teamsById } = context;
    const bestBatterPick = pickBestBatter(context);
    const bestBowlerPick = pickBestBowler(context);
    const bestStandPick = pickBestPartnership(context);
    const turningPoint = findTurningPoint(context, mode);
    const dominance = evaluateDominance(context, mode);

    const activeInnings =
      centreData.inningsDetails.find((i) => i.isBatting) ??
      centreData.inningsDetails[centreData.inningsDetails.length - 1];

    const bestBatter = bestBatterPick
      ? {
          headline: `${bestBatterPick.batter.name} — ${bestBatterPick.batter.runs}${!bestBatterPick.batter.isOut ? '*' : ''} (${bestBatterPick.batter.balls} balls)`,
          detail:
            mode === 'simple'
              ? `Scored ${bestBatterPick.batter.runs} runs (${bestBatterPick.batter.fours} fours, ${bestBatterPick.batter.sixes} sixes) at a scoring pace of ${bestBatterPick.batter.strikeRate} runs per 100 balls for ${teamsById[bestBatterPick.innings.battingTeamId]?.name ?? 'their team'}.`
              : `Anchored ${bestBatterPick.innings.label} from #${bestBatterPick.batter.battingPosition} (${bestBatterPick.batter.playerRole}) with SR ${bestBatterPick.batter.strikeRate} against an innings run rate of ${bestBatterPick.innings.runRate}.`,
        }
      : {
          headline: 'Awaiting first innings',
          detail: 'Batter impact highlights will appear once batting begins.',
        };

    const mostEffectiveBowler = bestBowlerPick
      ? {
          headline: `${bestBowlerPick.bowler.name} — ${bestBowlerPick.bowler.wickets}/${bestBowlerPick.bowler.runs} (${bestBowlerPick.bowler.overs} ov)`,
          detail:
            mode === 'simple'
              ? `Took ${bestBowlerPick.bowler.wickets} key wicket${bestBowlerPick.bowler.wickets === 1 ? '' : 's'} while giving away only ${bestBowlerPick.bowler.economy} runs per over.`
              : `Combined strike impact (${bestBowlerPick.bowler.wickets} wkts) with tight containment (${bestBowlerPick.bowler.economy} Econ vs innings RR ${bestBowlerPick.innings.runRate}) across ${bestBowlerPick.bowler.overs} overs.`,
        }
      : {
          headline: 'Awaiting first spell',
          detail: 'Bowler effectiveness will update once overs are bowled.',
        };

    const bestPartnership = bestStandPick
      ? {
          headline: `${bestStandPick.partnership.totalRuns} runs (${bestStandPick.partnership.totalBalls} balls) — ${bestStandPick.partnership.batterOne} & ${bestStandPick.partnership.batterTwo}`,
          detail:
            mode === 'simple'
              ? `Together they built the biggest scoring stand of ${bestStandPick.innings.label}, keeping the scoreboard moving without losing a wicket.`
              : `Highest-value partnership for wicket #${bestStandPick.partnership.wicketNumber}: ${bestStandPick.partnership.batterOne} (${bestStandPick.partnership.batterOneRuns}) and ${bestStandPick.partnership.batterTwo} (${bestStandPick.partnership.batterTwoRuns}).`,
        }
      : {
          headline: 'No partnerships yet',
          detail: 'Partnership tracking begins once the opening pair takes guard.',
        };

    const matchSituation = activeInnings
      ? {
          headline: match.statusText,
          detail:
            mode === 'simple'
              ? `${teamsById[activeInnings.battingTeamId]?.name ?? 'Batting team'} have scored ${activeInnings.runs} runs while losing ${activeInnings.wickets} out of 10 wickets across ${activeInnings.overs} overs.`
              : `${activeInnings.label}: ${activeInnings.runs}/${activeInnings.wickets} (${activeInnings.overs} ov, CRR ${activeInnings.runRate})${match.target ? `, Target ${match.target} (RRR ${match.requiredRunRate})` : ''}.`,
        }
      : {
          headline: match.statusText,
          detail:
            mode === 'simple'
              ? `Scheduled for ${match.displayDate} at ${match.venue}. Each team gets its turn to bat and bowl once play starts.`
              : `Pre-match state at ${match.venue}, ${match.city}. Format: ${match.format}.`,
        };

    const sampleSr = bestBatterPick?.batter.strikeRate ?? '135.0';
    const sampleEcon = bestBowlerPick?.bowler.economy ?? '6.50';
    const sampleRr = activeInnings?.runRate ?? '6.00';
    const sampleWkts = activeInnings ? `${activeInnings.wickets}/10` : '0/10';

    const statConcepts =
      mode === 'simple'
        ? [
            {
              term: 'Strike Rate (SR)',
              valueExample: `e.g. ${sampleSr}`,
              explanation:
                'How many runs a batter would score in 100 balls. Higher means faster, more aggressive scoring.',
            },
            {
              term: 'Economy (Econ)',
              valueExample: `e.g. ${sampleEcon}`,
              explanation:
                'Average runs a bowler gives away per over (6 balls). Lower is better because it dries up scoring.',
            },
            {
              term: 'Wickets (W)',
              valueExample: `Current: ${sampleWkts}`,
              explanation:
                'Each team has 10 wickets (outs). Getting batters out ends their turn and brings in lower-order players.',
            },
            {
              term: 'Run Rate (RR)',
              valueExample: `Current: ${sampleRr}`,
              explanation:
                'Average runs scored per over by the whole batting team. Compare it to Required Run Rate (RRR) in a chase.',
            },
          ]
        : [
            {
              term: 'Strike Rate (SR)',
              valueExample: `Leader: ${sampleSr}`,
              explanation:
                'Runs per 100 balls faced. Evaluated against format par (Test ~45–60, ODI ~85–100, T20 ~135+) and pitch difficulty.',
            },
            {
              term: 'Economy Rate (Econ)',
              valueExample: `Leader: ${sampleEcon}`,
              explanation:
                'Runs conceded per 6 legal deliveries. Economy below the innings run rate exerts scoreboard pressure and forces false shots.',
            },
            {
              term: 'Wickets in Hand',
              valueExample: `Fallen: ${sampleWkts}`,
              explanation:
                'Remaining batting resources govern risk tolerance—teams with 6+ wickets left can accelerate sharply at the death.',
            },
            {
              term: 'CRR vs RRR',
              valueExample: `CRR ${sampleRr}${match.requiredRunRate ? ` / RRR ${match.requiredRunRate}` : ''}`,
              explanation:
                'Current Run Rate measures scoring speed so far; Required Run Rate tracks the exact pace needed per over to reach a chase target.',
            },
          ];

    return {
      providerLabel: this.displayName,
      mode,
      bestBatter,
      mostEffectiveBowler,
      bestPartnership,
      matchSituation,
      turningPoint,
      whoIsDominating: dominance,
      statConcepts,
    };
  }
}

export const defaultMatchExplanationProvider: MatchExplanationProvider =
  new RuleBasedMatchExplanationProvider();
