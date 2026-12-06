import type {
  CommentaryDelivery,
  DemoDeliveryEvent,
  InningsDetail,
  MatchCentreData,
  OverCommentaryGroup,
  PlaybackOutcome,
} from '../types/cricket';

export function parseOversToBalls(oversStr: string): number {
  const [wholeRaw, ballsRaw = '0'] = oversStr.split('.');
  const whole = Math.max(0, Number.parseInt(wholeRaw, 10) || 0);
  const rem = Math.max(0, Math.min(5, Number.parseInt(ballsRaw, 10) || 0));
  return whole * 6 + rem;
}

export function formatBallsToOvers(totalLegalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(totalLegalBalls));
  const whole = Math.floor(safeBalls / 6);
  const rem = safeBalls % 6;
  return `${whole}.${rem}`;
}

export interface CanonicalDeliveryNotation {
  /** Completed overs count before this delivery settles (0-based, matching scoreboard overs prefix). */
  completedOverPrefix: number;
  /** Standard cricket 1-based legal ball slot within the current over (always 1..6). */
  ballInOverSlot: number;
  /** Canonical cricket label matching scoreboard overs progression (e.g. '71.4'). */
  canonicalBallLabel: string;
  /** Scoreboard overs after this delivery resolves (wides/no-balls do not increment legal balls). */
  oversAfterDelivery: string;
  /** 1-based over currently in progress (e.g. Over 72 for 71.1..71.6). */
  overInProgressNumber: number;
  /** Original raw source ballNumber label preserved unchanged. */
  sourceBallLabel: string;
  /** True when source ballNumber conflicts with canonical completedOvers.ball or legal-ball progression. */
  hasSourceNotationConflict: boolean;
  conflictReason?: string;
}

/**
 * Derives consistent standard cricket delivery notation directly from cumulative legal balls
 * before the delivery (`0.1..0.6`, `71.1..71.6`) so scoreboard, commentary, 3D scene,
 * timelines, AI context, and future Rewind share one unambiguous convention without altering scores.
 */
export function deriveCanonicalDeliveryNotation(
  legalBallsBefore: number,
  delivery: Pick<
    DemoDeliveryEvent,
    'ballNumber' | 'overNumber' | 'isLegalDelivery' | 'outcome'
  >,
): CanonicalDeliveryNotation {
  const safeLegalBefore = Math.max(0, Math.floor(legalBallsBefore));
  const completedOverPrefix = Math.floor(safeLegalBefore / 6);
  const ballInOverSlot = (safeLegalBefore % 6) + 1;
  const canonicalBallLabel = `${completedOverPrefix}.${ballInOverSlot}`;
  const legalBallsAfter = safeLegalBefore + (delivery.isLegalDelivery ? 1 : 0);
  const oversAfterDelivery = formatBallsToOvers(legalBallsAfter);
  const overInProgressNumber = completedOverPrefix + 1;

  const [rawOverStr = '', rawBallStr = ''] = delivery.ballNumber.split('.');
  const rawOverParsed = Number.parseInt(rawOverStr, 10);
  const rawBallParsed = Number.parseInt(rawBallStr, 10);

  let hasSourceNotationConflict = false;
  let conflictReason: string | undefined;

  if (
    !Number.isFinite(rawOverParsed) ||
    !Number.isFinite(rawBallParsed) ||
    rawBallParsed < 1 ||
    rawBallParsed > 6
  ) {
    hasSourceNotationConflict = true;
    conflictReason = `Source delivery label "${delivery.ballNumber}" is outside standard 1–6 ball bounds; canonical label ${canonicalBallLabel} derived from legal-ball count.`;
  } else if (
    rawOverParsed === overInProgressNumber &&
    rawBallParsed === ballInOverSlot
  ) {
    hasSourceNotationConflict = true;
    conflictReason = `Source commentary uses 1-based over label "${delivery.ballNumber}" (Over ${overInProgressNumber}) while innings overs use completed-overs notation ("${canonicalBallLabel}").`;
  } else if (
    rawOverParsed !== completedOverPrefix ||
    rawBallParsed !== ballInOverSlot
  ) {
    hasSourceNotationConflict = true;
    conflictReason = `Source delivery label "${delivery.ballNumber}" conflicts with legal-ball position "${canonicalBallLabel}" (e.g., extra/partial over shift); canonical label preserves legal-ball order.`;
  }

  return {
    completedOverPrefix,
    ballInOverSlot,
    canonicalBallLabel,
    oversAfterDelivery,
    overInProgressNumber,
    sourceBallLabel: delivery.ballNumber,
    hasSourceNotationConflict,
    conflictReason,
  };
}

export function isLegalCommentaryDelivery(
  del: Pick<CommentaryDelivery, 'outcome' | 'extrasLabel'>,
): boolean {
  const extras = del.extrasLabel?.trim().toUpperCase() ?? '';
  if (extras === 'WD' || extras === 'NB' || extras === 'WIDE' || extras === 'NO-BALL') {
    return false;
  }
  if (/^w(?:ide)?$/i.test(del.outcome) && del.outcome !== 'W') {
    return false;
  }
  return true;
}

function mapCommentaryOutcome(
  del: CommentaryDelivery,
): PlaybackOutcome {
  if (!isLegalCommentaryDelivery(del)) {
    const extras = del.extrasLabel?.trim().toUpperCase() ?? '';
    return extras === 'NB' || extras === 'NO-BALL' ? 'no-ball' : 'wide';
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

export interface CanonicalCommentaryDelivery extends CommentaryDelivery {
  canonicalBallLabel: string;
  overInProgressNumber: number;
  legalBallsBefore: number;
  legalBallsAfter: number;
  oversAfterDelivery: string;
  isLegalDelivery: boolean;
  hasSourceNotationConflict: boolean;
  notationConflictReason?: string;
}

export interface CanonicalOverCommentaryGroup {
  inningsId: string;
  overNumber: number;
  bowlerName: string;
  runsInOver: number;
  wicketsInOver: number;
  scoreAfterOver: string;
  summary: string;
  canonicalRangeLabel: string;
  deliveries: CanonicalCommentaryDelivery[];
  hasSourceNotationConflict: boolean;
}

export interface CanonicalInningsCommentaryResult {
  inningsId: string;
  startLegalBalls: number;
  endLegalBalls: number;
  overs: CanonicalOverCommentaryGroup[];
  notationWarnings: string[];
  byDeliveryId: Record<string, CanonicalCommentaryDelivery>;
}

/**
 * Computes canonical ball labels for an innings' overCommentary groups using the
 * exact legal-ball anchor as deliveryPlaybackEngine (`endInningsBalls - trailingLegalBalls`
 * when the commentary reaches the innings' current/final over, or over-relative start
 * for non-trailing historical sample slices). Never modifies runs, wickets, tallies,
 * or raw source labels/IDs.
 */
export function annotateInningsCommentary(
  innings: Pick<InningsDetail, 'id' | 'overs' | 'isBatting'> | undefined,
  rawGroups: OverCommentaryGroup[],
): CanonicalInningsCommentaryResult {
  const sortedGroups = [...rawGroups].sort(
    (a, b) => a.overNumber - b.overNumber,
  );
  if (sortedGroups.length === 0) {
    const endLegal = innings ? parseOversToBalls(innings.overs) : 0;
    return {
      inningsId: innings?.id ?? '',
      startLegalBalls: endLegal,
      endLegalBalls: endLegal,
      overs: [],
      notationWarnings: [],
      byDeliveryId: {},
    };
  }

  const endInningsBalls = innings ? parseOversToBalls(innings.overs) : 0;
  const totalLegalInWindow = sortedGroups.reduce(
    (sum, grp) =>
      sum +
      grp.deliveries.filter((d) => isLegalCommentaryDelivery(d)).length,
    0,
  );
  const lastGroup = sortedGroups[sortedGroups.length - 1];
  const lastGroupLegal = lastGroup.deliveries.filter((d) =>
    isLegalCommentaryDelivery(d),
  ).length;
  const lastGroupOverMod = endInningsBalls % 6 === 0 ? 6 : endInningsBalls % 6;
  const completedWholeAtEnd = Math.floor(endInningsBalls / 6);
  const inProgressAtEnd =
    endInningsBalls === 0
      ? 1
      : completedWholeAtEnd + (endInningsBalls % 6 > 0 ? 1 : 0);

  const isTrailingToInningsEnd =
    Boolean(innings) &&
    (Boolean(innings?.isBatting) ||
      (lastGroupLegal === lastGroupOverMod &&
        (lastGroup.overNumber === inProgressAtEnd ||
          lastGroup.overNumber === completedWholeAtEnd)));

  let cursorLegalBalls: number;
  if (isTrailingToInningsEnd && innings) {
    cursorLegalBalls = Math.max(0, endInningsBalls - totalLegalInWindow);
  } else {
    const firstOverNum = Math.max(1, sortedGroups[0].overNumber);
    const firstBallRaw = Number.parseInt(
      sortedGroups[0].deliveries[0]?.ballNumber.split('.')[1] ?? '1',
      10,
    );
    const firstBallOffset = Number.isFinite(firstBallRaw)
      ? Math.max(0, Math.min(5, firstBallRaw - 1))
      : 0;
    cursorLegalBalls = (firstOverNum - 1) * 6 + firstBallOffset;
  }

  const startLegalBalls = cursorLegalBalls;
  const byDeliveryId: Record<string, CanonicalCommentaryDelivery> = {};
  const annotatedOvers: CanonicalOverCommentaryGroup[] = [];
  const oneBasedConflicts: CanonicalCommentaryDelivery[] = [];
  const positionConflicts: CanonicalCommentaryDelivery[] = [];

  sortedGroups.forEach((group, gIdx) => {
    // If non-trailing groups have a gap between overNumbers, jump cursor safely to that over start
    if (gIdx > 0 && !isTrailingToInningsEnd) {
      const prevOverNum = sortedGroups[gIdx - 1].overNumber;
      if (group.overNumber - prevOverNum > 1) {
        cursorLegalBalls = (group.overNumber - 1) * 6;
      }
    }

    const deliveries: CanonicalCommentaryDelivery[] = group.deliveries.map(
      (del) => {
        const legal = isLegalCommentaryDelivery(del);
        const notation = deriveCanonicalDeliveryNotation(cursorLegalBalls, {
          ballNumber: del.ballNumber,
          overNumber: group.overNumber,
          isLegalDelivery: legal,
          outcome: mapCommentaryOutcome(del),
        });
        const legalBefore = cursorLegalBalls;
        const legalAfter = legalBefore + (legal ? 1 : 0);
        cursorLegalBalls = legalAfter;

        const annotated: CanonicalCommentaryDelivery = {
          ...del,
          canonicalBallLabel: notation.canonicalBallLabel,
          overInProgressNumber: notation.overInProgressNumber,
          legalBallsBefore: legalBefore,
          legalBallsAfter: legalAfter,
          oversAfterDelivery: notation.oversAfterDelivery,
          isLegalDelivery: legal,
          hasSourceNotationConflict: notation.hasSourceNotationConflict,
          notationConflictReason: notation.conflictReason,
        };

        byDeliveryId[del.id] = annotated;
        if (notation.hasSourceNotationConflict) {
          if (notation.conflictReason?.includes('1-based over label')) {
            oneBasedConflicts.push(annotated);
          } else {
            positionConflicts.push(annotated);
          }
        }
        return annotated;
      },
    );

    const firstCan = deliveries[0]?.canonicalBallLabel;
    const lastCan = deliveries[deliveries.length - 1]?.canonicalBallLabel;
    const canonicalRangeLabel =
      firstCan && lastCan
        ? firstCan === lastCan
          ? firstCan
          : `${firstCan}–${lastCan}`
        : `${group.overNumber}`;

    annotatedOvers.push({
      inningsId: group.inningsId,
      overNumber: group.overNumber,
      bowlerName: group.bowlerName,
      runsInOver: group.runsInOver,
      wicketsInOver: group.wicketsInOver,
      scoreAfterOver: group.scoreAfterOver,
      summary: group.summary,
      canonicalRangeLabel,
      deliveries,
      hasSourceNotationConflict: deliveries.some(
        (d) => d.hasSourceNotationConflict,
      ),
    });
  });

  const notationWarnings: string[] = [];
  if (oneBasedConflicts.length > 0) {
    const first = oneBasedConflicts[0];
    const latest = oneBasedConflicts[oneBasedConflicts.length - 1];
    const srcSpan =
      first.ballNumber === latest.ballNumber
        ? `"${latest.ballNumber}"`
        : `"${first.ballNumber}–${latest.ballNumber}"`;
    const canSpan =
      first.canonicalBallLabel === latest.canonicalBallLabel
        ? `"${latest.canonicalBallLabel}"`
        : `"${first.canonicalBallLabel}–${latest.canonicalBallLabel}"`;
    notationWarnings.push(
      `Source commentary uses 1-based over notation (${srcSpan}) while innings overs count completed overs (${canSpan}); aligned delivery labels match scoreboard overs without altering scores.`,
    );
  }
  if (positionConflicts.length > 0) {
    const latest = positionConflicts[positionConflicts.length - 1];
    notationWarnings.push(
      `Source delivery label "${latest.ballNumber}" conflicts with legal-ball progression ("${latest.canonicalBallLabel}"); canonical ball positions are displayed without altering scores or tallies.`,
    );
  }

  return {
    inningsId: sortedGroups[0].inningsId,
    startLegalBalls,
    endLegalBalls: cursorLegalBalls,
    overs: annotatedOvers,
    notationWarnings,
    byDeliveryId,
  };
}

export interface MatchCentreCanonicalNotation {
  byInningsId: Record<string, CanonicalInningsCommentaryResult>;
  byDeliveryId: Record<string, CanonicalCommentaryDelivery>;
  allNotationWarnings: string[];
}

export function annotateMatchCentreCommentary(
  centreData: Pick<MatchCentreData, 'inningsDetails' | 'overCommentary'> | null | undefined,
): MatchCentreCanonicalNotation {
  if (!centreData || centreData.overCommentary.length === 0) {
    return {
      byInningsId: {},
      byDeliveryId: {},
      allNotationWarnings: [],
    };
  }

  const groupsByInnings = new Map<string, OverCommentaryGroup[]>();
  centreData.overCommentary.forEach((grp) => {
    const list = groupsByInnings.get(grp.inningsId) ?? [];
    list.push(grp);
    groupsByInnings.set(grp.inningsId, list);
  });

  const byInningsId: Record<string, CanonicalInningsCommentaryResult> = {};
  const byDeliveryId: Record<string, CanonicalCommentaryDelivery> = {};
  const allNotationWarnings: string[] = [];

  groupsByInnings.forEach((groups, inningsId) => {
    const inn = centreData.inningsDetails.find((i) => i.id === inningsId);
    const result = annotateInningsCommentary(inn, groups);
    byInningsId[inningsId] = result;
    Object.assign(byDeliveryId, result.byDeliveryId);
    result.notationWarnings.forEach((w) => {
      if (!allNotationWarnings.includes(w)) {
        allNotationWarnings.push(w);
      }
    });
  });

  return {
    byInningsId,
    byDeliveryId,
    allNotationWarnings,
  };
}
