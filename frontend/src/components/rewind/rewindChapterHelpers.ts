import type {
  MatchRewindMoment,
  MatchRewindMomentumShift,
  MatchRewindNarrative,
  MatchRewindReport,
} from '../../types/cricket';

export type RewindChapterId =
  | 'ch-01-opening'
  | 'ch-02-setup'
  | 'ch-03-story'
  | 'ch-04-moments'
  | 'ch-05-momentum'
  | 'ch-06-performers'
  | 'ch-07-finale';

export interface RewindChapterSpec {
  id: RewindChapterId;
  numberLabel: string;
  shortLabel: string;
  title: string;
}

export const REWIND_CHAPTERS: RewindChapterSpec[] = [
  {
    id: 'ch-01-opening',
    numberLabel: '01',
    shortLabel: 'Opening',
    title: 'Cinematic Opening',
  },
  {
    id: 'ch-02-setup',
    numberLabel: '02',
    shortLabel: 'Setup',
    title: 'The Match Setup',
  },
  {
    id: 'ch-03-story',
    numberLabel: '03',
    shortLabel: 'Story',
    title: 'The Story Unfolds',
  },
  {
    id: 'ch-04-moments',
    numberLabel: '04',
    shortLabel: 'Moments',
    title: 'Moments That Mattered',
  },
  {
    id: 'ch-05-momentum',
    numberLabel: '05',
    shortLabel: 'Momentum',
    title: 'The Momentum Shift',
  },
  {
    id: 'ch-06-performers',
    numberLabel: '06',
    shortLabel: 'Performers',
    title: 'The Performers',
  },
  {
    id: 'ch-07-finale',
    numberLabel: '07',
    shortLabel: 'Final',
    title: 'The Final Chapter',
  },
];

export type StoryHighlightKind = 'plain' | 'player' | 'notation' | 'stat';

export interface StoryTextSegment {
  text: string;
  kind: StoryHighlightKind;
}

export function splitBeatIntoSentences(block: string): string[] {
  const trimmed = block.trim();
  if (!trimmed) return [];

  // Split strictly at sentence boundaries (punctuation followed by space + uppercase/quote),
  // never splitting inside decimal cricket notation like 19.4, 71.4, or 3.58.
  const sentences = trimmed
    .split(/(?<=[.!?])\s+(?=[A-Z"'(\u201C])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  return sentences.length > 0 ? sentences : [trimmed];
}

function splitIntoEditorialBeats(block: string): string[] {
  const trimmed = block.trim();
  if (!trimmed) return [];

  const sentences = splitBeatIntoSentences(trimmed);

  if (sentences.length <= 1) {
    return [trimmed];
  }

  const beats: string[] = [];
  let current = '';
  let sentencesInBeat = 0;
  for (const sentence of sentences) {
    if (!current) {
      current = sentence;
      sentencesInBeat = 1;
    } else if (
      sentencesInBeat < 2 &&
      current.length + 1 + sentence.length <= 165 &&
      !current.includes('\n')
    ) {
      current = `${current} ${sentence}`;
      sentencesInBeat += 1;
    } else {
      beats.push(current);
      current = sentence;
      sentencesInBeat = 1;
    }
  }
  if (current) {
    beats.push(current);
  }
  return beats;
}

/**
 * Breaks narrative text into airy editorial beats without altering or rewriting any claims.
 * Preserves explicit paragraph breaks and splits dense single-block narratives into readable beats
 * so stories unfold progressively during scroll.
 */
export function splitNarrativeIntoParagraphs(
  narrative: Pick<MatchRewindNarrative, 'openingSummary' | 'mainNarrative'> | null,
  fallbackOverview: string,
): { lead: string; paragraphs: string[] } {
  if (!narrative) {
    const cleanFallback = fallbackOverview.trim();
    return {
      lead: cleanFallback,
      paragraphs: cleanFallback ? splitIntoEditorialBeats(cleanFallback) : [],
    };
  }

  const lead = narrative.openingSummary.trim();
  const explicitBlocks = narrative.mainNarrative
    .split(/\n{2,}/)
    .flatMap((block) => block.split(/\n+/))
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  if (explicitBlocks.length === 0) {
    return { lead, paragraphs: [] };
  }

  const editorialBeats = explicitBlocks.flatMap((block) =>
    block.length > 260 || explicitBlocks.length === 1
      ? splitIntoEditorialBeats(block)
      : [block],
  );

  return { lead, paragraphs: editorialBeats };
}

/**
 * Extracts verified player names from a deterministic MatchRewindReport for safe inline highlighting.
 */
export function collectVerifiedPlayerNames(report: MatchRewindReport): string[] {
  const names = new Set<string>();
  if (report.highlights.bestBatting?.name) {
    names.add(report.highlights.bestBatting.name);
  }
  if (report.highlights.bestBowling?.name) {
    names.add(report.highlights.bestBowling.name);
  }
  report.highlights.importantPartnerships.forEach((p) => {
    if (p.batterOne) names.add(p.batterOne);
    if (p.batterTwo) names.add(p.batterTwo);
  });
  report.highlights.notableContributions.forEach((c) => {
    if (c.name) names.add(c.name);
  });
  report.keyMoments.forEach((m) => {
    m.playersInvolved.forEach((name) => {
      if (name) names.add(name);
    });
  });

  // Sort longest first so full names match before shorter surnames if overlapping
  return Array.from(names)
    .map((n) => n.trim())
    .filter((n) => n.length >= 3)
    .sort((a, b) => b.length - a.length);
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Non-destructively tokenizes a narrative paragraph to emphasize verified player names,
 * canonical over/ball notation (e.g. 19.4, Over 72), and score/stat figures.
 */
export function tokenizeStoryParagraph(
  text: string,
  verifiedPlayerNames: string[],
): StoryTextSegment[] {
  if (!text) return [];

  const parts: string[] = [];
  if (verifiedPlayerNames.length > 0) {
    const escapedNames = verifiedPlayerNames.map(escapeRegExp).join('|');
    parts.push(`\\b(?:${escapedNames})\\b`);
  }
  // Canonical ball/over references: "19.4", "71.4 ov", "Over 18", "Overs 16–20"
  parts.push(
    '\\bOvers?\\s+\\d+(?:[–-]\\d+)?(?:\\.\\d+)?\\b|\\b\\d{1,3}\\.[1-6](?:\\s*ov)?\\b',
  );
  // Scorecard & figures: "245/10", "5/28", "42 runs", "4 wickets", "148.6 SR", "10.20 RPO"
  parts.push(
    '\\b\\d{1,3}\\/\\d{1,2}\\*?\\b|\\b\\d+(?:\\.\\d+)?\\s*(?:runs?|wickets?|wkts?|balls?|RPO|SR|Econ)\\b',
  );

  const regex = new RegExp(`(${parts.join('|')})`, 'g');
  const playerSet = new Set(verifiedPlayerNames.map((n) => n.toLowerCase()));
  const segments: StoryTextSegment[] = [];
  let cursor = 0;

  let match: RegExpExecArray | null = regex.exec(text);
  while (match !== null) {
    if (match.index > cursor) {
      segments.push({
        text: text.slice(cursor, match.index),
        kind: 'plain',
      });
    }
    const token = match[0];
    let kind: StoryHighlightKind = 'stat';
    if (playerSet.has(token.toLowerCase())) {
      kind = 'player';
    } else if (/^overs?\s+\d/i.test(token) || /^\d{1,3}\.[1-6]/.test(token)) {
      kind = 'notation';
    }
    segments.push({ text: token, kind });
    cursor = match.index + token.length;
    match = regex.exec(text);
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), kind: 'plain' });
  }

  return segments;
}

export type MomentAnimationCategory =
  | 'wicket-impact'
  | 'boundary-surge'
  | 'turning-anchor'
  | 'partnership-rise';

export function getMomentAnimationCategory(
  moment: MatchRewindMoment,
): MomentAnimationCategory {
  if (
    moment.category === 'wicket' ||
    moment.category === 'wicket-cluster' ||
    moment.category === 'bowling-spell' ||
    moment.category === 'scoring-squeeze'
  ) {
    return 'wicket-impact';
  }
  if (
    moment.category === 'six' ||
    moment.category === 'boundary' ||
    moment.category === 'scoring-surge'
  ) {
    return 'boundary-surge';
  }
  if (
    moment.category === 'lead-change' ||
    moment.category === 'chase-turning-point'
  ) {
    return 'turning-anchor';
  }
  return 'partnership-rise';
}

export interface MomentumChartNode {
  shift: MatchRewindMomentumShift;
  /** Signed intensity (-100 bowling-side to +100 batting-side) derived strictly from direction, RPO, and wickets. */
  momentumIndex: number;
  startOver: number | null;
  endOver: number | null;
  isBoundaryOutcome: boolean;
  /** True only when this node directly continues the measured over sequence from the previous node in the same innings. */
  connectedToPrevious: boolean;
}

export interface MomentumInningsTrack {
  inningsId: string;
  inningsNumber: number;
  label: string;
  battingTeamId: string;
  nodes: MomentumChartNode[];
  hasUnmeasuredGap: boolean;
}

function parseOverRange(overRangeLabel: string): {
  startOver: number | null;
  endOver: number | null;
} {
  const rangeMatch = /(\d+)\s*[–-]\s*(\d+)/.exec(overRangeLabel);
  if (rangeMatch) {
    return {
      startOver: Number(rangeMatch[1]),
      endOver: Number(rangeMatch[2]),
    };
  }
  const singleMatch = /(\d+(?:\.\d+)?)/.exec(overRangeLabel);
  if (singleMatch) {
    const val = Math.floor(Number(singleMatch[1]));
    return { startOver: val, endOver: val };
  }
  return { startOver: null, endOver: null };
}

function computeMomentumIndex(shift: MatchRewindMomentumShift): number {
  const rpo = shift.runRateInPhase ?? 0;
  const wkts = shift.wicketsInPhase ?? 0;

  switch (shift.direction) {
    case 'batting-surge':
      return Math.min(88, Math.round(32 + Math.max(0, rpo - 3) * 6));
    case 'bowling-strike':
      return -Math.min(88, Math.round(28 + wkts * 18));
    case 'lead-swing':
      return 54;
    case 'chase-turning':
      return wkts >= 2 ? -62 : 66;
    case 'balance-shift':
    default:
      return Math.max(-22, Math.min(22, Math.round((rpo - 5) * 4 - wkts * 8)));
  }
}

/**
 * Organizes deterministic MatchRewindMomentumShift data by innings and strictly avoids
 * bridging SVG chart lines across innings breaks or unmeasured over gaps.
 */
export function buildHonestMomentumTracks(
  report: MatchRewindReport,
): MomentumInningsTrack[] {
  if (report.momentumTimeline.length === 0) return [];

  const summaryByInnings = new Map(
    report.summary.inningsSummaries.map((s) => [s.inningsId, s]),
  );

  const grouped = new Map<string, MatchRewindMomentumShift[]>();
  report.momentumTimeline.forEach((shift) => {
    const existing = grouped.get(shift.inningsId);
    if (existing) existing.push(shift);
    else grouped.set(shift.inningsId, [shift]);
  });

  const tracks: MomentumInningsTrack[] = [];

  grouped.forEach((shifts, inningsId) => {
    const innSum = summaryByInnings.get(inningsId);
    let prevEndOver: number | null = null;
    let prevWasBoundary = false;
    let hasUnmeasuredGap = false;

    const nodes: MomentumChartNode[] = shifts.map((shift, idx) => {
      const { startOver, endOver } = parseOverRange(shift.overRangeLabel);
      const isBoundaryOutcome =
        shift.direction === 'lead-swing' || shift.direction === 'chase-turning';

      let connectedToPrevious = false;
      if (
        idx > 0 &&
        !isBoundaryOutcome &&
        !prevWasBoundary &&
        prevEndOver !== null &&
        startOver !== null
      ) {
        if (startOver <= prevEndOver + 1) {
          connectedToPrevious = true;
        } else {
          hasUnmeasuredGap = true;
        }
      } else if (idx > 0 && (isBoundaryOutcome || prevWasBoundary)) {
        // Boundary milestones (e.g. 68.2 ov lead or 78.3 ov chase result) after partial over samples must not fake continuous line interpolation
        if (prevEndOver !== null && startOver !== null && startOver > prevEndOver + 1) {
          hasUnmeasuredGap = true;
        }
      }

      prevEndOver = endOver;
      prevWasBoundary = isBoundaryOutcome;

      return {
        shift,
        momentumIndex: computeMomentumIndex(shift),
        startOver,
        endOver,
        isBoundaryOutcome,
        connectedToPrevious,
      };
    });

    tracks.push({
      inningsId,
      inningsNumber: innSum?.inningsNumber ?? shifts[0]?.inningsNumber ?? 1,
      label: innSum?.label ?? `Innings ${shifts[0]?.inningsNumber ?? 1}`,
      battingTeamId: innSum?.battingTeamId ?? shifts[0]?.teamBenefitingId ?? '',
      nodes,
      hasUnmeasuredGap,
    });
  });

  return tracks.sort((a, b) => a.inningsNumber - b.inningsNumber);
}

export type DataIntegrityStatus =
  | 'consistent'
  | 'partially-consistent'
  | 'conflicting';

export interface DataIntegrityReportSummary {
  status: DataIntegrityStatus;
  statusLabel: string;
  explanation: string;
  provenanceLabel: string;
  scorecardConsistencyStatus: string;
  commentaryCoverageLabel: string;
  sampledVsTotalOvers: string;
  discrepancyCount: number;
  totalDisclosureCount: number;
  conflicts: string[];
  limitations: string[];
  unsupportedClaims: string[];
  aiDisclosure: string | null;
}

const INTEGRITY_PROVENANCE_LABELS: Record<
  MatchRewindReport['dataQuality']['provenance'],
  string
> = {
  'authored-sample': 'Authored Sample Data',
  'synthetic-summary': 'Synthetic Summary Sample',
  'match-summary-only': 'Summary-Only Fixture',
};

/**
 * Derives the Phase 5.5.1 Data Integrity Report exclusively from MatchRewindReport.dataQuality
 * without inventing confidence percentages or suppressing any conflict/limitation.
 */
export function buildDataIntegrityReportSummary(
  report: MatchRewindReport,
  aiDisclosure: string | null = null,
): DataIntegrityReportSummary {
  const dq = report.dataQuality;
  const discrepancyCount = dq.conflicts.length;

  let status: DataIntegrityStatus = 'consistent';
  let statusLabel = 'Consistent';
  let explanation =
    'Available authored sample data supports the displayed scorecard and timeline claims.';

  if (discrepancyCount > 0) {
    status = 'conflicting';
    statusLabel = 'Conflicting';
    explanation =
      'Important scorecard or source discrepancies exist. Disputed figures are preserved with explicit disclosures rather than smoothed over.';
  } else if (
    dq.provenance !== 'authored-sample' ||
    dq.hasIncompleteDeliverySequence ||
    dq.hasSyntheticScorecards ||
    dq.hasSyntheticDeliveries ||
    dq.missingCommentaryInningsIds.length > 0 ||
    dq.partialOversInningsIds.length > 0 ||
    dq.limitations.length > 0 ||
    dq.unsupportedClaims.length > 0
  ) {
    status = 'partially-consistent';
    statusLabel = 'Partially Consistent';
    explanation =
      'Core match totals are consistent, but commentary or over-by-over coverage is sampled or incomplete.';
  }

  const scorecardConsistencyStatus =
    discrepancyCount > 0
      ? `Disputed (${discrepancyCount} conflict${discrepancyCount === 1 ? '' : 's'})`
      : dq.provenance === 'match-summary-only'
        ? 'Summary Only'
        : 'Consistent';

  const commentaryCoverageLabel =
    dq.authoredDeliveriesCount > 0
      ? `${dq.authoredOversCount} authored over(s) · ${dq.authoredDeliveriesCount} deliveries`
      : 'No ball-by-ball commentary';

  const sampledVsTotalOvers = report.summary.totalOversBowled
    ? `${dq.authoredOversCount} authored / ${report.summary.totalOversBowled} total ov`
    : `${dq.authoredOversCount} authored ov`;

  const cleanAiDisclosure =
    typeof aiDisclosure === 'string' && aiDisclosure.trim().length > 0
      ? aiDisclosure.trim()
      : null;

  const totalDisclosureCount =
    dq.conflicts.length +
    dq.limitations.length +
    dq.unsupportedClaims.length +
    (cleanAiDisclosure ? 1 : 0);

  return {
    status,
    statusLabel,
    explanation,
    provenanceLabel: INTEGRITY_PROVENANCE_LABELS[dq.provenance],
    scorecardConsistencyStatus,
    commentaryCoverageLabel,
    sampledVsTotalOvers,
    discrepancyCount,
    totalDisclosureCount,
    conflicts: dq.conflicts,
    limitations: dq.limitations,
    unsupportedClaims: dq.unsupportedClaims,
    aiDisclosure: cleanAiDisclosure,
  };
}

/**
 * Produces a concise, factual documentary bridge cue between chapters derived strictly
 * from the selected match's format, innings structure, and available MatchRewindReport data.
 */
export function buildChapterTransitionCue(
  report: MatchRewindReport,
  toChapterId: RewindChapterId,
): string {
  const { format, inningsSummaries, resultText } = report.summary;
  const innCount = inningsSummaries.length;

  switch (toChapterId) {
    case 'ch-02-setup':
      return format === 'TEST'
        ? `${format} · ${innCount || 'Multi'}-innings context`
        : `${format} · ${innCount || 2}-innings stage`;
    case 'ch-03-story':
      return report.keyMoments.length > 0
        ? `${report.keyMoments.length} verified timeline beats`
        : 'Summary-derived progression';
    case 'ch-04-moments':
      return report.turningPoints.length > 0
        ? `${report.turningPoints.length} turning-point inflection(s)`
        : 'Chronological match record';
    case 'ch-05-momentum':
      return report.momentumTimeline.length > 0
        ? `${report.momentumTimeline.length} measured phase shift(s)`
        : 'Phase telemetry check';
    case 'ch-06-performers':
      return report.highlights.bestBatting || report.highlights.bestBowling
        ? 'Individual & stand impact'
        : 'Limited player records';
    case 'ch-07-finale':
      return resultText;
    case 'ch-01-opening':
    default:
      return `${format} · ${report.summary.venue}`;
  }
}

/**
 * Strictly links Chapter 03 story beats to verified MatchRewindMoments using only
 * exact canonical ball notation (e.g. "19.4") present in the beat text.
 * Never guesses from approximate player names or scores.
 */
export function linkStoryBeatsToMoments(
  beats: string[],
  moments: MatchRewindMoment[],
): (MatchRewindMoment | null)[] {
  if (beats.length === 0 || moments.length === 0) {
    return beats.map(() => null);
  }

  const byCanonicalBall = new Map<string, MatchRewindMoment>();
  moments.forEach((m) => {
    if (m.canonicalBallLabel && !byCanonicalBall.has(m.canonicalBallLabel)) {
      byCanonicalBall.set(m.canonicalBallLabel, m);
    }
  });

  return beats.map((beat) => {
    const ballMatches = beat.match(/\b\d{1,3}\.[1-6]\b/g);
    if (!ballMatches) return null;
    for (const ball of ballMatches) {
      const matched = byCanonicalBall.get(ball);
      if (matched) return matched;
    }
    return null;
  });
}
