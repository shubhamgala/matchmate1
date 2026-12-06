import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  History,
  Info,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  TrendingUp,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  fetchMatchRewindWithFallback,
  type FetchMatchRewindOptions,
  type MatchRewindWithFallbackResult,
} from '../../services/aiApi';
import { buildMatchRewind } from '../../services/matchRewindEngine';
import {
  useRewindAudioNarration,
  type NarrationSpeed,
} from '../../hooks/useRewindAudioNarration';
import {
  scrollToRewindChapter,
  useRewindScrollSystem,
} from '../../hooks/useRewindScrollSystem';
import type {
  Match,
  MatchCentreData,
  MatchRewindConfidence,
  MatchRewindMoment,
  MatchRewindNarrative,
  MatchRewindNarrativeMode,
  MatchRewindReport,
  Team,
} from '../../types/cricket';
import { TeamLogo } from '../common/TeamLogo';
import {
  buildChapterTransitionCue,
  buildDataIntegrityReportSummary,
  buildHonestMomentumTracks,
  collectVerifiedPlayerNames,
  getMomentAnimationCategory,
  linkStoryBeatsToMoments,
  REWIND_CHAPTERS,
  splitBeatIntoSentences,
  splitNarrativeIntoParagraphs,
  tokenizeStoryParagraph,
  type MomentumInningsTrack,
  type RewindChapterId,
} from './rewindChapterHelpers';

export interface MatchRewindPageProps {
  matches: Match[];
  centreDataById?: Record<string, MatchCentreData>;
  teamsById: Record<string, Team>;
  onSelectMatch: (match: Match) => void;
  initialMatchId?: string;
  initialNarrativeMode?: MatchRewindNarrativeMode;
  initialNarrative?: MatchRewindNarrative | null;
  initialAiError?: string | null;
  autoFetchOnMount?: boolean;
  fetchRewindFn?: (
    options: FetchMatchRewindOptions,
  ) => Promise<MatchRewindWithFallbackResult>;
}

const MODE_OPTIONS: {
  id: MatchRewindNarrativeMode;
  label: string;
  targetWords: string;
  subtitle: string;
}[] = [
  {
    id: 'quick',
    label: 'Quick Rewind',
    targetWords: '~100–150w',
    subtitle: 'Result & top moments',
  },
  {
    id: 'full',
    label: 'Full Match Story',
    targetWords: '~250–400w',
    subtitle: 'Chronological story',
  },
  {
    id: 'deep',
    label: 'Deep Analysis',
    targetWords: '~450–650w',
    subtitle: 'Tactical & phase breakdown',
  },
];

const PROVENANCE_LABEL_MAP: Record<
  MatchRewindReport['summary']['provenance'],
  string
> = {
  'authored-sample': 'AUTHORED SAMPLE DATA · NOT LIVE TELEMETRY',
  'synthetic-summary': 'SYNTHETIC SAMPLE SCORECARD & DELIVERIES',
  'match-summary-only': 'SUMMARY-ONLY FIXTURE · LIMITED CHRONOLOGY',
};

const CONFIDENCE_BADGE_MAP: Record<
  MatchRewindConfidence,
  { label: string; tone: string }
> = {
  'verified-authored': { label: 'Authored Sample', tone: 'authored' },
  'scorecard-derived': { label: 'Scorecard Derived', tone: 'scorecard' },
  'synthetic-sample': { label: 'Synthetic Sample', tone: 'synthetic' },
  'summary-only': { label: 'Summary Only', tone: 'summary' },
};

const CATEGORY_LABEL_MAP: Record<MatchRewindMoment['category'], string> = {
  boundary: 'Boundary',
  six: 'Six',
  wicket: 'Wicket',
  'wicket-cluster': 'Wicket Cluster',
  partnership: 'Partnership',
  'scoring-surge': 'Scoring Surge',
  'scoring-squeeze': 'Bowling Squeeze',
  'bowling-spell': 'Bowling Spell',
  'phase-shift': 'Phase Shift',
  'innings-milestone': 'Milestone',
  'lead-change': 'Lead Swing',
  'chase-turning-point': 'Chase Decider',
};

function renderHighlightedParagraph(
  text: string,
  verifiedPlayerNames: string[],
) {
  const segments = tokenizeStoryParagraph(text, verifiedPlayerNames);
  return segments.map((seg, idx) => {
    if (seg.kind === 'player') {
      return (
        <mark key={idx} className="rw-tok-player">
          {seg.text}
        </mark>
      );
    }
    if (seg.kind === 'notation') {
      return (
        <span key={idx} className="rw-tok-notation tabular-nums">
          {seg.text}
        </span>
      );
    }
    if (seg.kind === 'stat') {
      return (
        <strong key={idx} className="rw-tok-stat tabular-nums">
          {seg.text}
        </strong>
      );
    }
    return <span key={idx}>{seg.text}</span>;
  });
}

function MomentumTrackVisual({
  track,
  teamsById,
}: {
  track: MomentumInningsTrack;
  teamsById: Record<string, Team>;
}) {
  const width = 680;
  const height = 210;
  const padX = 64;
  const midY = 108;
  const ampY = 48;
  const count = track.nodes.length;

  const coords = track.nodes.map((node, idx) => {
    const x =
      count === 1
        ? width / 2
        : padX + (idx / (count - 1)) * (width - padX * 2);
    const y = midY - (node.momentumIndex / 100) * ampY;
    return { x, y, node };
  });

  // Build separate SVG paths ONLY across contiguous measured phases (never bridge unmeasured gaps)
  const pathSegments: string[] = [];
  let currentPath: string[] = [];
  coords.forEach((pt, idx) => {
    if (idx === 0 || !pt.node.connectedToPrevious) {
      if (currentPath.length >= 2) {
        pathSegments.push(currentPath.join(' '));
      }
      currentPath = [`M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`];
    } else {
      const prev = coords[idx - 1];
      const ctrlX = ((prev.x + pt.x) / 2).toFixed(1);
      currentPath.push(
        `C ${ctrlX} ${prev.y.toFixed(1)}, ${ctrlX} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
      );
    }
  });
  if (currentPath.length >= 2) {
    pathSegments.push(currentPath.join(' '));
  }

  // Gap connectors rendered distinctly as short dashed indicators (never solid measured curves)
  const gapConnectors: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let i = 1; i < coords.length; i += 1) {
    if (!coords[i].node.connectedToPrevious) {
      gapConnectors.push({
        x1: coords[i - 1].x,
        y1: coords[i - 1].y,
        x2: coords[i].x,
        y2: coords[i].y,
      });
    }
  }

  return (
    <div className="rw-mom-track-block">
      <div className="rw-mom-track-header">
        <div>
          <span className="rw-mom-inn-eyebrow">
            INNINGS {track.inningsNumber}
          </span>
          <h3 className="rw-mom-track-title">{track.label}</h3>
        </div>
        {track.hasUnmeasuredGap && (
          <span className="rw-mom-gap-badge">
            <Info size={12} />
            <span>Unmeasured overs left unbridged</span>
          </span>
        )}
      </div>

      <div className="rw-mom-svg-shell">
        <svg
          className="rw-mom-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Momentum phases for ${track.label}`}
        >
          <defs>
            <linearGradient
              id={`rw-grad-${track.inningsId}`}
              x1="0"
              y1="0"
              x2="1"
              y2="0"
            >
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="55%" stopColor="#14b8a6" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          {/* Reference zones: Batting Surge above baseline, Bowling Control below */}
          <line
            x1={24}
            y1={midY}
            x2={width - 24}
            y2={midY}
            stroke="rgba(148, 163, 184, 0.24)"
            strokeDasharray="4 4"
          />
          <text
            x={24}
            y={18}
            fill="rgba(94, 234, 212, 0.72)"
            fontSize="10"
            fontWeight="700"
          >
            BATTING SURGE
          </text>
          <text
            x={24}
            y={height - 10}
            fill="rgba(252, 165, 165, 0.72)"
            fontSize="10"
            fontWeight="700"
          >
            BOWLING PRESSURE / WICKETS
          </text>

          {/* Dashed unmeasured transition markers (explicitly not measured continuous lines) */}
          {gapConnectors.map((gap, gIdx) => (
            <line
              key={`gap-${gIdx}`}
              x1={gap.x1}
              y1={gap.y1}
              x2={gap.x2}
              y2={gap.y2}
              stroke="rgba(148, 163, 184, 0.25)"
              strokeWidth="1.5"
              strokeDasharray="3 6"
            />
          ))}

          {/* Solid progressively drawn curves ONLY for contiguous measured phase windows */}
          {pathSegments.map((d, pIdx) => (
            <path
              key={`seg-${pIdx}`}
              d={d}
              fill="none"
              stroke={`url(#rw-grad-${track.inningsId})`}
              strokeWidth="3"
              strokeLinecap="round"
              className="rw-mom-svg-path"
            />
          ))}

          {/* Timeline Phase Nodes */}
          {coords.map(({ x, y, node }) => {
            const isBowling = node.shift.direction === 'bowling-strike';
            const fill = isBowling
              ? '#f87171'
              : node.isBoundaryOutcome
                ? '#fbbf24'
                : '#2dd4bf';
            return (
              <g key={node.shift.id} className="rw-mom-node">
                <circle
                  cx={x}
                  cy={y}
                  r={node.isBoundaryOutcome ? 8 : 6.5}
                  fill="#071122"
                  stroke={fill}
                  strokeWidth="2.8"
                />
                <text
                  x={x}
                  y={y > midY ? y + 20 : y - 14}
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="10.5"
                  fontWeight="700"
                >
                  {node.shift.overRangeLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="rw-mom-shift-list">
        {track.nodes.map(({ shift }) => {
          const conf = CONFIDENCE_BADGE_MAP[shift.confidence];
          const benefitShort =
            teamsById[shift.teamBenefitingId]?.shortName ??
            shift.teamBenefitingId.toUpperCase();
          return (
            <article key={shift.id} className="rw-mom-shift-item">
              <div className="rw-mom-shift-top">
                <span className={`rw-direction-pill dir-${shift.direction}`}>
                  {benefitShort} · {shift.phaseLabel}
                </span>
                <span className="rw-ball-chip tabular-nums">
                  {shift.overRangeLabel}
                </span>
                <span className={`rw-conf-pill tone-${conf.tone}`}>
                  {conf.label}
                </span>
              </div>
              <h4>{shift.title}</h4>
              <p>{shift.summary}</p>
              {shift.evidence.length > 0 && (
                <div className="rw-evidence-list">
                  {shift.evidence.map((ev) => (
                    <span key={ev} className="rw-evidence-chip tabular-nums">
                      {ev}
                    </span>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

export function MatchRewindPage({
  matches,
  centreDataById = {},
  teamsById,
  onSelectMatch,
  initialMatchId,
  initialNarrativeMode = 'full',
  initialNarrative = null,
  initialAiError = null,
  autoFetchOnMount = true,
  fetchRewindFn = fetchMatchRewindWithFallback,
}: MatchRewindPageProps) {
  const completedMatches = useMemo(
    () => matches.filter((m) => m.status === 'completed'),
    [matches],
  );

  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    () =>
      completedMatches.find((m) => m.id === initialMatchId)?.id ??
      completedMatches[0]?.id ??
      '',
  );
  const [narrativeMode, setNarrativeMode] = useState<MatchRewindNarrativeMode>(
    initialNarrativeMode,
  );
  const [hasExplicitModeSelection, setHasExplicitModeSelection] =
    useState<boolean>(false);
  const [narrative, setNarrative] = useState<MatchRewindNarrative | null>(
    initialNarrative,
  );
  const [aiError, setAiError] = useState<string | null>(initialAiError);
  const [isLoadingAi, setIsLoadingAi] = useState<boolean>(false);
  const [selectedInningsFilter, setSelectedInningsFilter] =
    useState<string>('all');
  const [selectedMomentId, setSelectedMomentId] = useState<string | null>(null);
  const [isIntegrityExpanded, setIsIntegrityExpanded] = useState<boolean>(false);
  const [activeChapter, setActiveChapter] =
    useState<RewindChapterId>('ch-01-opening');

  const rootRef = useRef<HTMLDivElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);

  const selectedMatch = useMemo(
    () =>
      completedMatches.find((m) => m.id === selectedMatchId) ??
      completedMatches[0] ??
      null,
    [completedMatches, selectedMatchId],
  );

  const selectedCentreData = selectedMatch
    ? centreDataById[selectedMatch.id] ?? null
    : null;

  const report = useMemo<MatchRewindReport | null>(() => {
    if (!selectedMatch) return null;
    return buildMatchRewind(selectedMatch, selectedCentreData, teamsById);
  }, [selectedMatch, selectedCentreData, teamsById]);

  const momentsById = useMemo(() => {
    const map = new Map<string, MatchRewindMoment>();
    if (!report) return map;
    report.keyMoments.forEach((m) => map.set(m.id, m));
    report.turningPoints.forEach((m) => map.set(m.id, m));
    return map;
  }, [report]);

  const verifiedPlayerNames = useMemo(
    () => (report ? collectVerifiedPlayerNames(report) : []),
    [report],
  );

  const momentumTracks = useMemo(
    () => (report ? buildHonestMomentumTracks(report) : []),
    [report],
  );

  const requestNarrative = useCallback(
    async (matchObj: Match, mode: MatchRewindNarrativeMode) => {
      const requestId = ++requestSeqRef.current;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsLoadingAi(true);
      setAiError(null);

      try {
        const res = await fetchRewindFn({
          match: matchObj,
          centreData: centreDataById[matchObj.id] ?? null,
          teamsById,
          narrativeMode: mode,
          signal: controller.signal,
        });

        if (controller.signal.aborted || requestId !== requestSeqRef.current) {
          return;
        }

        if (res.aiAvailable && res.narrative) {
          setNarrative(res.narrative);
          setAiError(null);
        } else {
          setNarrative(null);
          setAiError(
            res.fallbackReason ||
              'Gemini AI narrative is unavailable; showing deterministic rewind report.',
          );
        }
      } catch (err) {
        if (controller.signal.aborted || requestId !== requestSeqRef.current) {
          return;
        }
        setNarrative(null);
        setAiError(
          err instanceof Error
            ? err.message
            : 'Unable to reach AI Match Rewind service; deterministic report active.',
        );
      } finally {
        if (requestId === requestSeqRef.current) {
          setIsLoadingAi(false);
        }
      }
    },
    [centreDataById, teamsById, fetchRewindFn],
  );

  useEffect(() => {
    setSelectedInningsFilter('all');
    setSelectedMomentId(null);
    setIsIntegrityExpanded(false);
    setActiveChapter('ch-01-opening');
  }, [selectedMatch?.id]);

  useEffect(() => {
    if (!autoFetchOnMount || !selectedMatch) return;
    void requestNarrative(selectedMatch, narrativeMode);

    return () => {
      abortControllerRef.current?.abort();
    };
  }, [autoFetchOnMount, selectedMatch, narrativeMode, requestNarrative]);

  const handleActiveChapterChange = useCallback((chapterId: RewindChapterId) => {
    setActiveChapter((prev) => (prev === chapterId ? prev : chapterId));
  }, []);

  const activeNarrativeMatchesSelection =
    narrative &&
    selectedMatch &&
    narrative.matchId === selectedMatch.id &&
    narrative.narrativeMode === narrativeMode;
  const shownNarrative = activeNarrativeMatchesSelection ? narrative : null;

  const filteredMoments = useMemo(() => {
    if (!report) return [];
    return selectedInningsFilter === 'all'
      ? report.keyMoments
      : report.keyMoments.filter((m) => m.inningsId === selectedInningsFilter);
  }, [report, selectedInningsFilter]);

  const activeMoment = useMemo(() => {
    if (filteredMoments.length === 0) return null;
    return (
      filteredMoments.find((m) => m.id === selectedMomentId) ??
      filteredMoments.find((m) => m.isTurningPointCandidate) ??
      filteredMoments[0]
    );
  }, [filteredMoments, selectedMomentId]);

  useRewindScrollSystem({
    rootRef,
    progressFillRef,
    structureKey: `${selectedMatch?.id ?? 'none'}:${selectedMatch?.format ?? 'none'}:${selectedInningsFilter}`,
    narrativeKey: `${shownNarrative?.title ?? 'fallback'}:${narrativeMode}:${isLoadingAi ? 'loading' : 'ready'}`,
    onActiveChapterChange: handleActiveChapterChange,
  });

  const storyChunks = useMemo(
    () =>
      splitNarrativeIntoParagraphs(
        shownNarrative,
        report?.summary.storyOverview ?? '',
      ),
    [shownNarrative, report?.summary.storyOverview],
  );

  const linkedMomentsByBeat = useMemo(
    () =>
      report
        ? linkStoryBeatsToMoments(storyChunks.paragraphs, report.keyMoments)
        : [],
    [storyChunks.paragraphs, report],
  );

  const audio = useRewindAudioNarration({
    matchId: selectedMatch?.id ?? '',
    report,
    narrative: shownNarrative ?? null,
    storyLead: storyChunks.lead,
    storyParagraphs: storyChunks.paragraphs,
  });

  // Gently bring the active narrated sentence into view without aggressive scrolling
  useEffect(() => {
    if (
      audio.playbackState !== 'playing' ||
      audio.activeBeatIndex === null ||
      audio.activeSentenceIndex === null
    ) {
      return;
    }
    const target = rootRef.current?.querySelector<HTMLElement>(
      `.rw-story-sentence.is-active-sentence`,
    );
    target?.scrollIntoView({
      behavior:
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      block: 'nearest',
    });
  }, [audio.playbackState, audio.activeBeatIndex, audio.activeSentenceIndex]);

  if (completedMatches.length === 0 || !selectedMatch || !report) {
    return (
      <section className="rw-page" aria-label="Match Rewind">
        <div className="empty-state">
          <RotateCcw size={24} />
          <h3>No Completed Matches Available for Rewind</h3>
          <p>
            Match Rewind unlocks after fixtures finish. Upcoming and live matches
            cannot be opened as completed stories.
          </p>
        </div>
      </section>
    );
  }

  const homeTeam = teamsById[selectedMatch.homeTeamId];
  const awayTeam = teamsById[selectedMatch.awayTeamId];

  const handleSelectCompletedMatch = (
    matchId: string,
    scrollToOpening = false,
  ) => {
    if (matchId === selectedMatchId) {
      if (scrollToOpening) {
        scrollToRewindChapter(rootRef.current, 'ch-01-opening');
      }
      return;
    }
    setSelectedMatchId(matchId);
    setNarrative(null);
    setAiError(null);
    setActiveChapter('ch-01-opening');
    if (!hasExplicitModeSelection) {
      setNarrativeMode(initialNarrativeMode);
    }
    if (scrollToOpening) {
      window.requestAnimationFrame(() => {
        scrollToRewindChapter(rootRef.current, 'ch-01-opening');
      });
    }
  };

  const handleSelectMode = (mode: MatchRewindNarrativeMode) => {
    setHasExplicitModeSelection(true);
    if (mode === narrativeMode) {
      void requestNarrative(selectedMatch, mode);
      return;
    }
    setNarrativeMode(mode);
  };

  const activeMomentLinkedBeatIndex = useMemo(() => {
    if (!activeMoment) return null;
    const idx = linkedMomentsByBeat.findIndex((m) => m?.id === activeMoment.id);
    return idx >= 0 ? idx : null;
  }, [activeMoment, linkedMomentsByBeat]);

  const handleReturnToStoryBeat = (beatIdx: number) => {
    const target = rootRef.current?.querySelector<HTMLElement>(
      `[data-story-beat="${beatIdx}"]`,
    );
    target?.scrollIntoView({
      behavior:
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
      block: 'center',
    });
  };

  const handleJumpToChapter = (chapterId: RewindChapterId) => {
    setActiveChapter(chapterId);
    scrollToRewindChapter(rootRef.current, chapterId);
  };

  const handleSelectTurningPoint = (tp: MatchRewindMoment) => {
    if (
      selectedInningsFilter !== 'all' &&
      selectedInningsFilter !== tp.inningsId
    ) {
      setSelectedInningsFilter('all');
    }
    setSelectedMomentId(tp.id);
    window.requestAnimationFrame(() => {
      const target = rootRef.current?.querySelector<HTMLElement>(
        `[data-moment-id="${tp.id}"]`,
      );
      target?.scrollIntoView({
        behavior:
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
            ? 'auto'
            : 'smooth',
        block: 'nearest',
      });
    });
  };

  const hasPerformerData =
    Boolean(report.highlights.bestBatting) ||
    Boolean(report.highlights.bestBowling) ||
    report.highlights.importantPartnerships.length > 0 ||
    report.highlights.notableContributions.length > 0;

  const eventCounts = useMemo(() => {
    const counts = { wickets: 0, sixes: 0, fours: 0 };
    report.keyMoments.forEach((m) => {
      if (m.category === 'wicket') counts.wickets += 1;
      else if (m.category === 'six') counts.sixes += 1;
      else if (m.category === 'boundary') counts.fours += 1;
    });
    return counts;
  }, [report.keyMoments]);

  const headlineScoreSummary = report.summary.inningsSummaries
    .map((inn) => {
      const batShort =
        teamsById[inn.battingTeamId]?.shortName ??
        inn.battingTeamId.toUpperCase();
      return `${batShort} ${inn.runs}/${inn.wickets}${inn.declared ? 'd' : ''}`;
    })
    .join('  ·  ');

  const integrityReport = buildDataIntegrityReportSummary(
    report,
    shownNarrative?.dataCoverageDisclosure ?? null,
  );

  const activeChapterIndex = REWIND_CHAPTERS.findIndex(
    (c) => c.id === activeChapter,
  );

  return (
    <div ref={rootRef} className="rw-page rw-cinema-shell">
      {/* Top Scroll Progress Bar */}
      <div className="rw-scroll-progress-track" aria-hidden="true">
        <div ref={progressFillRef} className="rw-scroll-progress-fill" />
      </div>

      {/* Sticky Editorial Chapter Navigation & Match Switcher Bar */}
      <div className="rw-sticky-nav-shell">
        <nav
          className="rw-chapter-rail"
          aria-label="Match Rewind Story Chapters"
        >
          {REWIND_CHAPTERS.map((chapter) => {
            const isActive = activeChapter === chapter.id;
            return (
              <button
                key={chapter.id}
                type="button"
                className={`rw-chapter-btn ${isActive ? 'active' : ''}`}
                onClick={() => handleJumpToChapter(chapter.id)}
                aria-current={isActive ? 'location' : undefined}
              >
                <span className="rw-chapter-num tabular-nums">
                  {chapter.numberLabel}
                </span>
                <span className="rw-chapter-label">{chapter.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        <div className="rw-rail-meta">
          <span className="rw-rail-progress-text tabular-nums">
            CH {String(Math.max(1, activeChapterIndex + 1)).padStart(2, '0')} /{' '}
            {String(REWIND_CHAPTERS.length).padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* Optional Device-Generated Audio Storytelling Bar (Never Autoplays) */}
      <section className="rw-audio-bar" aria-label="Audio Match Storytelling">
        <div className="rw-audio-info">
          <div className="rw-audio-badge-row">
            <span className="rw-audio-badge">
              <Volume2 size={13} />
              <span>Device-Generated Narration (Browser SpeechSynthesis)</span>
            </span>
            <span
              className={`rw-audio-waveform state-${audio.playbackState}`}
              role="img"
              aria-label={`Playback-state indicator: ${audio.playbackState}`}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((barIdx) => (
                <span
                  key={barIdx}
                  className="rw-wave-bar"
                  style={{ '--rw-bar-delay': `${barIdx * 75}ms` } as Record<string, string>}
                />
              ))}
            </span>
          </div>
          <span className="rw-audio-chapter-label tabular-nums" aria-live="polite">
            {audio.isSupported
              ? `${audio.currentChapterLabel} · ${audio.currentSegmentIndex + 1}/${Math.max(1, audio.totalSegments)}`
              : 'Device speech synthesis is unavailable in this browser.'}
          </span>
        </div>

        {audio.isSupported && (
          <div className="rw-audio-controls">
            <button
              type="button"
              className="rw-audio-icon-btn"
              onClick={audio.prevChapter}
              aria-label="Previous narration chapter"
              disabled={audio.totalSegments === 0}
            >
              <SkipBack size={14} />
            </button>

            {audio.playbackState === 'playing' ? (
              <button
                type="button"
                className="rw-audio-primary-btn"
                onClick={audio.pause}
                aria-label="Pause narration"
              >
                <Pause size={14} />
                <span>Pause</span>
              </button>
            ) : audio.playbackState === 'paused' ? (
              <button
                type="button"
                className="rw-audio-primary-btn"
                onClick={audio.resume}
                aria-label="Resume narration"
              >
                <Play size={14} />
                <span>Resume</span>
              </button>
            ) : (
              <button
                type="button"
                className="rw-audio-primary-btn"
                onClick={audio.play}
                aria-label="Play narration"
                disabled={audio.totalSegments === 0}
              >
                <Play size={14} />
                <span>Listen</span>
              </button>
            )}

            <button
              type="button"
              className="rw-audio-icon-btn"
              onClick={audio.stop}
              aria-label="Stop narration"
              disabled={audio.playbackState === 'idle'}
            >
              <Square size={13} />
            </button>

            <button
              type="button"
              className="rw-audio-icon-btn"
              onClick={audio.nextChapter}
              aria-label="Next narration chapter"
              disabled={audio.totalSegments === 0}
            >
              <SkipForward size={14} />
            </button>

            <div className="rw-audio-speeds" role="group" aria-label="Narration speed">
              {([0.9, 1, 1.15, 1.3] as NarrationSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`rw-audio-speed-btn tabular-nums ${
                    audio.rate === spd ? 'active' : ''
                  }`}
                  onClick={() => audio.setRate(spd)}
                  aria-pressed={audio.rate === spd}
                >
                  {spd}×
                </button>
              ))}
            </div>

            <div className="rw-audio-progress-track" aria-hidden="true">
              <div
                className="rw-audio-progress-fill"
                style={{ width: `${audio.progressPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Completed Fixture Switcher */}
      <section
        className="rw-fixture-bar"
        aria-label="Select Completed Match for Rewind"
      >
        <div className="rw-fixture-bar-head">
          <span className="rw-selector-label">
            Completed Match Archive ({completedMatches.length})
          </span>
          <span className="rw-provenance-pill">
            {PROVENANCE_LABEL_MAP[report.dataQuality.provenance]}
          </span>
        </div>
        <div
          className="rw-match-selector-strip"
          role="tablist"
          aria-label="Completed matches for Match Rewind"
        >
          {completedMatches.map((m) => {
            const hTeam = teamsById[m.homeTeamId];
            const aTeam = teamsById[m.awayTeamId];
            const isSelected = m.id === selectedMatch.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`rw-match-chip ${isSelected ? 'active' : ''}`}
                onClick={() => handleSelectCompletedMatch(m.id)}
              >
                <span className="rw-match-chip-top">
                  <strong>
                    {hTeam?.shortName ?? m.homeTeamId} vs{' '}
                    {aTeam?.shortName ?? m.awayTeamId}
                  </strong>
                  <span className="rw-format-tag">{m.format}</span>
                </span>
                <span className="rw-match-chip-result">{m.statusText}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ================================================================
          CHAPTER 01 – CINEMATIC OPENING
         ================================================================ */}
      <section
        id="ch-01-opening"
        data-rw-chapter="ch-01-opening"
        className="rw-chapter rw-ch1-hero"
        aria-label="Chapter 01: Cinematic Opening"
      >
        <div className="rw-ch1-bg-zoom" aria-hidden="true">
          <div className="rw-ch1-lights" />
          <svg
            className="rw-ch1-stadium-svg"
            viewBox="0 0 1200 420"
            preserveAspectRatio="none"
          >
            <ellipse
              cx="600"
              cy="410"
              rx="560"
              ry="240"
              fill="none"
              stroke="rgba(56, 189, 248, 0.2)"
              strokeWidth="1.2"
              strokeDasharray="6 10"
            />
            <ellipse
              cx="600"
              cy="410"
              rx="340"
              ry="140"
              fill="none"
              stroke="rgba(20, 184, 166, 0.25)"
              strokeWidth="1.1"
            />
          </svg>
        </div>

        <div className="rw-ch1-inner">
          <div className="rw-ch1-topline" data-rw-stage="eyebrow">
            <span className="rw-brand-pill">
              <RotateCcw size={13} />
              <span>CHAPTER 01 · AI MATCH REWIND</span>
            </span>

            <div
              className={`rw-ai-status-pill ${
                isLoadingAi
                  ? 'is-loading'
                  : shownNarrative
                    ? shownNarrative.cached
                      ? 'is-cached'
                      : 'is-ready'
                    : 'is-fallback'
              }`}
              role="status"
            >
              <Sparkles size={13} />
              <span>
                {isLoadingAi
                  ? 'Composing AI Story...'
                  : shownNarrative
                    ? shownNarrative.cached
                      ? `AI Ready · Cached (${shownNarrative.model.name})`
                      : `AI Ready · ${shownNarrative.model.name}`
                    : 'Deterministic Fallback Active'}
              </span>
            </div>
          </div>

          <div className="rw-ch1-headline-block" data-rw-stage="headline">
            <p className="rw-ch1-promise">
              Missed the match? Relive the story, one moment at a time.
            </p>
            <div className="rw-ch1-teams-lockup">
              <div className="rw-ch1-team-badge">
                {homeTeam && <TeamLogo team={homeTeam} size="lg" />}
                <span>{report.summary.teams.homeName}</span>
              </div>
              <span className="rw-ch1-vs">VS</span>
              <div className="rw-ch1-team-badge">
                {awayTeam && <TeamLogo team={awayTeam} size="lg" />}
                <span>{report.summary.teams.awayName}</span>
              </div>
            </div>
            <h1 className="rw-ch1-title">
              {shownNarrative?.title ?? report.summary.storyHeadline}
            </h1>
          </div>

          <div className="rw-ch1-meta-bar" data-rw-stage="score">
            <div className="rw-ch1-meta-items">
              <span>{report.summary.competition}</span>
              <span aria-hidden="true">·</span>
              <span>
                <MapPin size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                {report.summary.venue}, {report.summary.city}
              </span>
              <span aria-hidden="true">·</span>
              <span>{report.summary.displayDate}</span>
            </div>

            {headlineScoreSummary && (
              <div className="rw-ch1-score-line tabular-nums">
                {headlineScoreSummary}
              </div>
            )}

            <div className="rw-ch1-result-banner">
              <Trophy size={16} />
              <strong>{report.summary.resultText}</strong>
            </div>
          </div>

          <div className="rw-ch1-footer" data-rw-stage="cue">
            <button
              type="button"
              className="rw-scroll-cue-btn"
              onClick={() => handleJumpToChapter('ch-02-setup')}
            >
              <span>Missed the match? Relive every moment.</span>
              <ChevronDown size={16} className="rw-scroll-cue-arrow" />
            </button>

            <span className="rw-ch1-backdrop-note">
              Atmospheric broadcast illustration · Not live match footage
            </span>
          </div>
        </div>
      </section>

      <div className="rw-chapter-bridge" data-format={report.summary.format}>
        <span>{buildChapterTransitionCue(report, 'ch-02-setup')}</span>
      </div>

      {/* ================================================================
          CHAPTER 02 – THE MATCH SETUP
         ================================================================ */}
      <section
        id="ch-02-setup"
        data-rw-chapter="ch-02-setup"
        className="rw-chapter rw-ch2-setup"
        aria-label="Chapter 02: The Match Setup"
      >
        <header className="rw-chapter-header">
          <span className="rw-chapter-eyebrow">CHAPTER 02 · THE MATCH SETUP</span>
          <h2 className="rw-chapter-title">
            Setting the Stage in {report.summary.city}
          </h2>
          <p className="rw-chapter-lead">
            {report.summary.series} ({report.summary.format}) ·{' '}
            {report.summary.venue}
          </p>
        </header>

        <div className="rw-setup-context-strip">
          <div className="rw-setup-fact">
            <span className="rw-fact-k">Competition</span>
            <strong className="rw-fact-v">{report.summary.competition}</strong>
          </div>
          <div className="rw-setup-fact">
            <span className="rw-fact-k">Toss &amp; Opening Call</span>
            <strong className="rw-fact-v">
              {report.summary.toss ??
                'Toss record not recorded in available match summary'}
            </strong>
          </div>
          <div className="rw-setup-fact">
            <span className="rw-fact-k">Sample Overs Logged</span>
            <strong className="rw-fact-v tabular-nums">
              {report.summary.totalOversBowled
                ? `${report.summary.totalOversBowled} overs across ${report.summary.inningsSummaries.length} innings`
                : 'Summary totals only'}
            </strong>
          </div>
        </div>

        {report.summary.inningsSummaries.length === 0 ? (
          <div className="rw-missing-data-panel">
            <Info size={16} />
            <div>
              <strong>Detailed Innings Breakdown Unavailable</strong>
              <p>
                Only fixture-level summary metadata is available for this
                match. No innings-by-innings scorecard figures were invented.
              </p>
            </div>
          </div>
        ) : (
          <div className="rw-setup-innings-grid">
            {report.summary.inningsSummaries.map((inn) => {
              const batTeam = teamsById[inn.battingTeamId];
              return (
                <article
                  key={inn.inningsId}
                  className="rw-setup-innings-card"
                >
                  <div className="rw-setup-inn-top">
                    <div className="rw-setup-inn-team">
                      {batTeam && <TeamLogo team={batTeam} size="sm" />}
                      <span>{inn.label}</span>
                    </div>
                    <span className="rw-inn-chip tabular-nums">
                      Inn {inn.inningsNumber}
                    </span>
                  </div>

                  <div className="rw-setup-score-hero tabular-nums">
                    <span
                      className="rw-count-runs"
                      data-countup-target={inn.runs}
                      data-countup-suffix=""
                    >
                      {inn.runs}
                    </span>
                    <span className="rw-score-slash">/</span>
                    <span
                      className="rw-count-wkts"
                      data-countup-target={inn.wickets}
                      data-countup-suffix={inn.declared ? 'd' : ''}
                    >
                      {inn.wickets}
                      {inn.declared ? 'd' : ''}
                    </span>
                  </div>

                  <div className="rw-setup-inn-meta tabular-nums">
                    <span>{inn.overs} overs</span>
                    {inn.runRate && <span>RR {inn.runRate}</span>}
                    {inn.targetSet !== undefined && (
                      <span>Target {inn.targetSet}</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ================================================================
          CHAPTER 03 – THE STORY UNFOLDS
         ================================================================ */}
      <section
        id="ch-03-story"
        data-rw-chapter="ch-03-story"
        className="rw-chapter rw-ch3-story"
        aria-label="Chapter 03: The Story Unfolds"
      >
        <div className="rw-ch3-layout">
          <div className="rw-ch3-sticky-col">
            <span className="rw-chapter-eyebrow">
              CHAPTER 03 · THE STORY UNFOLDS
            </span>
            <h2 className="rw-chapter-title">
              {shownNarrative?.title ?? 'How the Contest Unfolded'}
            </h2>
            <p className="rw-chapter-lead">
              {shownNarrative?.subtitle ??
                'Narrative beats strictly grounded in verified match telemetry.'}
            </p>

            <div
              className="rw-mode-pills rw-mode-pills-vertical"
              role="group"
              aria-label="Narrative mode"
            >
              {MODE_OPTIONS.map((opt) => {
                const isActiveMode = narrativeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`rw-mode-btn ${isActiveMode ? 'active' : ''}`}
                    onClick={() => handleSelectMode(opt.id)}
                    aria-pressed={isActiveMode}
                  >
                    <span className="rw-mode-btn-top">
                      <strong>{opt.label}</strong>
                      <span className="rw-mode-btn-badges">
                        {isActiveMode && (
                          <span className="rw-mode-active-tag">ACTIVE</span>
                        )}
                        <span>{opt.targetWords}</span>
                      </span>
                    </span>
                    <span className="rw-mode-btn-sub">{opt.subtitle}</span>
                  </button>
                );
              })}
            </div>

            {shownNarrative && (
              <div className="rw-story-source-meta">
                <span className="rw-source-badge ai">
                  <Sparkles size={12} />
                  <span>
                    AI NARRATIVE ·{' '}
                    {MODE_OPTIONS.find(
                      (m) => m.id === shownNarrative.narrativeMode,
                    )?.label.toUpperCase()}
                  </span>
                </span>
                <span className="rw-model-badge">
                  {shownNarrative.model.name}
                </span>
                {shownNarrative.cached && (
                  <span className="rw-cached-badge">
                    <CheckCircle2 size={12} />
                    <span>Cached</span>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="rw-ch3-flow-col">
            {isLoadingAi && (
              <div className="rw-loading-card" role="status" aria-live="polite">
                <div className="pb-loading-spinner" aria-hidden="true" />
                <div>
                  <strong>
                    Composing{' '}
                    {MODE_OPTIONS.find((m) => m.id === narrativeMode)?.label} via
                    Gemini AI...
                  </strong>
                  <p>
                    Grounding narrative in deterministic MatchRewindReport for{' '}
                    {report.summary.teams.homeShort} vs{' '}
                    {report.summary.teams.awayShort}.
                  </p>
                </div>
              </div>
            )}

            {!isLoadingAi && !shownNarrative && (
              <div className="rw-fallback-shell">
                <div className="rw-ai-fallback-banner" role="alert">
                  <div className="rw-fallback-text">
                    <AlertTriangle size={16} />
                    <div>
                      <strong>
                        Deterministic Rewind Report Active (AI Unavailable)
                      </strong>
                      <p>
                        {aiError ??
                          'Gemini AI narrative has not loaded. Displaying only verified deterministic report summaries.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary rw-retry-btn"
                    onClick={() =>
                      void requestNarrative(selectedMatch, narrativeMode)
                    }
                  >
                    <RefreshCw size={14} />
                    <span>Retry AI Rewind</span>
                  </button>
                </div>

                <div className="rw-fallback-summary-shell">
                  <div className="rw-story-badges">
                    <span className="rw-source-badge deterministic">
                      DETERMINISTIC REPORT SUMMARY · NOT AI GENERATED
                    </span>
                    <span className="rw-mode-tag">
                      Completeness: {report.summary.completenessLevel}
                    </span>
                  </div>
                  <div className="rw-fallback-summary-list">
                    {storyChunks.paragraphs.map((para, idx) => (
                      <p key={idx} className="rw-story-paragraph rw-fallback-summary-item">
                        {renderHighlightedParagraph(para, verifiedPlayerNames)}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!isLoadingAi && shownNarrative && (
              <article className="rw-story-beats">
                {storyChunks.lead && (
                  <blockquote className="rw-story-paragraph rw-story-opening-quote">
                    {renderHighlightedParagraph(
                      storyChunks.lead,
                      verifiedPlayerNames,
                    )}
                  </blockquote>
                )}

                <div className="rw-story-beat-timeline">
                  {storyChunks.paragraphs.map((para, idx) => {
                    const isBeatActive = audio.activeBeatIndex === idx;
                    const linkedMoment = linkedMomentsByBeat[idx] ?? null;
                    const isLinkedSelected =
                      Boolean(linkedMoment) &&
                      activeMoment?.id === linkedMoment?.id;
                    const sentences = splitBeatIntoSentences(para);
                    return (
                      <div
                        key={idx}
                        data-story-beat={idx}
                        data-linked-moment={linkedMoment?.id ?? undefined}
                        className={`rw-story-paragraph rw-story-beat-row ${
                          isBeatActive ? 'is-narrating' : ''
                        } ${isLinkedSelected ? 'is-linked-active' : ''}`}
                      >
                        <span
                          className="rw-story-beat-num tabular-nums"
                          aria-hidden="true"
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="rw-story-beat-content">
                          <p className="rw-story-beat-p">
                            {sentences.map((sentence, sIdx) => {
                              const isSentenceActive =
                                isBeatActive && audio.activeSentenceIndex === sIdx;
                              return (
                                <span
                                  key={sIdx}
                                  className={`rw-story-sentence ${
                                    isSentenceActive ? 'is-active-sentence' : ''
                                  }`}
                                >
                                  {renderHighlightedParagraph(
                                    sentence,
                                    verifiedPlayerNames,
                                  )}
                                  {sIdx < sentences.length - 1 ? ' ' : ''}
                                </span>
                              );
                            })}
                          </p>
                          {linkedMoment && (
                            <button
                              type="button"
                              className="rw-beat-jump-btn tabular-nums"
                              onClick={() => handleSelectTurningPoint(linkedMoment)}
                            >
                              <span>
                                Inspect{' '}
                                {linkedMoment.canonicalBallLabel ??
                                  linkedMoment.overRangeLabel}{' '}
                                in Timeline
                              </span>
                              <ArrowRight size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {shownNarrative.keyMomentExplanations.length > 0 && (
                  <div className="rw-story-paragraph rw-moment-explanations">
                    <h4>Key Moment Annotations</h4>
                    <div className="rw-moment-exp-grid">
                      {shownNarrative.keyMomentExplanations.map((item) => {
                        const matched = momentsById.get(item.momentId);
                        const labelChip =
                          matched?.canonicalBallLabel ??
                          matched?.overRangeLabel ??
                          null;
                        return (
                          <div
                            key={item.momentId}
                            className="rw-moment-exp-card"
                          >
                            <div className="rw-moment-exp-head">
                              {labelChip && (
                                <span className="rw-ball-chip tabular-nums">
                                  {labelChip}
                                </span>
                              )}
                              <strong>{matched?.title ?? item.momentId}</strong>
                            </div>
                            <p>{item.explanation}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            )}
          </div>
        </div>
      </section>

      {/* ================================================================
          CHAPTER 04 – MOMENTS THAT MATTERED
         ================================================================ */}
      <section
        id="ch-04-moments"
        data-rw-chapter="ch-04-moments"
        className="rw-chapter rw-ch4-moments"
        aria-label="Chapter 04: Moments That Mattered"
      >
        <div className="rw-chapter-header-row">
          <header className="rw-chapter-header">
            <span className="rw-chapter-eyebrow">
              CHAPTER 04 · MOMENTS THAT MATTERED
            </span>
            <h2 className="rw-chapter-title">
              Key Inflections &amp; Chronological Beats
            </h2>
            <p className="rw-chapter-lead">
              Verified events in canonical over.ball notation, highlighting{' '}
              {report.turningPoints.length} turning-point candidate(s).
            </p>
          </header>

          {report.inningsTimelines.length > 1 && (
            <div
              className="filter-pills"
              role="group"
              aria-label="Filter timeline by innings"
            >
              <button
                type="button"
                className={`filter-pill ${
                  selectedInningsFilter === 'all' ? 'active' : ''
                }`}
                onClick={() => setSelectedInningsFilter('all')}
              >
                All Innings ({report.keyMoments.length})
              </button>
              {report.inningsTimelines.map((tl) => (
                <button
                  key={tl.inningsId}
                  type="button"
                  className={`filter-pill ${
                    selectedInningsFilter === tl.inningsId ? 'active' : ''
                  }`}
                  onClick={() => setSelectedInningsFilter(tl.inningsId)}
                >
                  {tl.label} ({tl.moments.length})
                </button>
              ))}
            </div>
          )}
        </div>

        {report.turningPoints.length > 0 && (
          <div
            className="rw-tp-spotlight-section"
            aria-label="Turning-Point Spotlight Cards"
          >
            <div className="rw-tp-spotlight-grid">
              {report.turningPoints.map((tp, idx) => {
                const conf = CONFIDENCE_BADGE_MAP[tp.confidence];
                const posLabel =
                  tp.canonicalBallLabel ??
                  tp.overRangeLabel ??
                  `Innings ${tp.inningsNumber}`;
                const teamShort =
                  teamsById[tp.teamInvolvedId]?.shortName ??
                  tp.teamInvolvedId.toUpperCase();
                const isMajor = idx === 0 || tp.turningPointScore >= 75;
                const isSelected = activeMoment?.id === tp.id;

                return (
                  <button
                    key={`tp-card-${tp.id}`}
                    type="button"
                    onClick={() => handleSelectTurningPoint(tp)}
                    aria-pressed={isSelected}
                    className={`rw-tp-doc-card ${isMajor ? 'is-major' : ''} ${
                      isSelected ? 'is-selected' : ''
                    }`}
                  >
                    <div className="rw-tp-doc-top">
                      <span className="rw-tp-badge">
                        <Flame size={11} />
                        <span>
                          {isMajor ? 'MAJOR TURNING POINT' : 'TURNING POINT'}
                        </span>
                      </span>
                      <span className="rw-ball-chip tabular-nums">
                        {posLabel}
                      </span>
                      <span className={`rw-conf-pill tone-${conf.tone}`}>
                        {conf.label}
                      </span>
                    </div>

                    <h3 className="rw-tp-doc-title">{tp.title}</h3>

                    <div className="rw-tp-doc-context tabular-nums">
                      <span>Inn {tp.inningsNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span>{teamShort}</span>
                      {tp.playersInvolved.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{tp.playersInvolved.join(', ')}</span>
                        </>
                      )}
                    </div>

                    <div className="rw-tp-bea-grid">
                      <div className="rw-tp-bea-step">
                        <span className="rw-fact-k">Before</span>
                        <span className="rw-tp-bea-val tabular-nums">
                          {tp.scoreBefore ?? 'Prior score unavailable'}
                        </span>
                      </div>
                      <div className="rw-tp-bea-step is-event">
                        <span className="rw-fact-k">The Event</span>
                        <span className="rw-tp-bea-val">{tp.description}</span>
                      </div>
                      <div className="rw-tp-bea-step">
                        <span className="rw-fact-k">After</span>
                        <span className="rw-tp-bea-val tabular-nums">
                          {tp.scoreAfter ?? 'Post-event score unavailable'}
                        </span>
                      </div>
                    </div>

                    <p className="rw-tp-doc-why">
                      <strong>Why it mattered: </strong>
                      {tp.significanceReason}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {filteredMoments.length === 0 ? (
          <div className="rw-missing-data-panel">
            <Clock size={18} />
            <div>
              <strong>No Detailed Chronological Moments Recorded</strong>
              <p>
                Ball-by-ball or innings breakdown records are not available for
                this selection.
              </p>
            </div>
          </div>
        ) : (
          <div className="rw-moments-interactive-layout">
            <div className="rw-moments-stream">
              {filteredMoments.map((moment) => {
                const conf = CONFIDENCE_BADGE_MAP[moment.confidence];
                const marker =
                  moment.canonicalBallLabel ??
                  moment.overRangeLabel ??
                  `Innings ${moment.inningsNumber}`;
                const animKind = getMomentAnimationCategory(moment);
                const isSelected = activeMoment?.id === moment.id;
                return (
                  <button
                    key={moment.id}
                    type="button"
                    data-moment-id={moment.id}
                    data-moment-anim={animKind}
                    data-turning-point={
                      moment.isTurningPointCandidate ? 'true' : 'false'
                    }
                    aria-pressed={isSelected}
                    onClick={() => setSelectedMomentId(moment.id)}
                    className={`rw-moment-entry anim-${animKind} cat-${moment.category} ${
                      moment.isTurningPointCandidate ? 'is-turning-point' : ''
                    } ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div className="rw-moment-rail tabular-nums">
                      <span
                        className={`rw-ball-chip ${
                          !moment.canonicalBallLabel && !moment.overRangeLabel
                            ? 'muted'
                            : ''
                        }`}
                        data-source-ball={moment.sourceBallLabel ?? undefined}
                        title={
                          moment.canonicalBallLabel &&
                          moment.sourceBallLabel &&
                          moment.canonicalBallLabel !== moment.sourceBallLabel
                            ? `Canonical ${moment.canonicalBallLabel} (source label ${moment.sourceBallLabel})`
                            : undefined
                        }
                      >
                        {marker}
                      </span>
                      <span className="rw-inn-chip">
                        Inn {moment.inningsNumber}
                      </span>
                    </div>

                    <div className="rw-moment-body">
                      <div className="rw-moment-badges">
                        <span className={`rw-cat-pill cat-${animKind}`}>
                          {CATEGORY_LABEL_MAP[moment.category]}
                        </span>
                        {moment.isTurningPointCandidate && (
                          <span className="rw-tp-badge">
                            <Flame size={11} />
                            <span>TURNING POINT</span>
                          </span>
                        )}
                        <span className={`rw-conf-pill tone-${conf.tone}`}>
                          {conf.label}
                        </span>
                      </div>

                      <h3 className="rw-moment-title">{moment.title}</h3>
                      <p className="rw-moment-desc">{moment.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeMoment && (
              <aside
                className="rw-moment-detail-panel"
                aria-label="Selected Timeline Event Details"
              >
                <div className="rw-moment-detail-head">
                  <span className="rw-chapter-eyebrow">
                    EVENT CONTEXT · INN {activeMoment.inningsNumber}
                  </span>
                  <span className="rw-ball-chip tabular-nums">
                    {activeMoment.canonicalBallLabel ??
                      activeMoment.overRangeLabel ??
                      `Innings ${activeMoment.inningsNumber}`}
                  </span>
                </div>

                <h3 className="rw-moment-detail-title">
                  {activeMoment.title}
                </h3>
                <p className="rw-moment-desc">{activeMoment.description}</p>

                <div className="rw-moment-detail-why">
                  <strong>
                    {activeMoment.isTurningPointCandidate
                      ? 'Turning-Point Significance'
                      : 'Match Context'}
                  </strong>
                  <p>{activeMoment.significanceReason}</p>
                </div>

                <dl className="rw-moment-detail-facts tabular-nums">
                  <div>
                    <dt>Category</dt>
                    <dd>{CATEGORY_LABEL_MAP[activeMoment.category]}</dd>
                  </div>
                  <div>
                    <dt>Provenance</dt>
                    <dd>{CONFIDENCE_BADGE_MAP[activeMoment.confidence].label}</dd>
                  </div>
                  {activeMoment.playersInvolved.length > 0 && (
                    <div>
                      <dt>Players Involved</dt>
                      <dd>{activeMoment.playersInvolved.join(', ')}</dd>
                    </div>
                  )}
                  {(activeMoment.scoreBefore || activeMoment.scoreAfter) && (
                    <div>
                      <dt>Score Context</dt>
                      <dd>
                        {activeMoment.scoreBefore
                          ? `${activeMoment.scoreBefore} → ${activeMoment.scoreAfter ?? ''}`
                          : activeMoment.scoreAfter}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="rw-detail-actions">
                  {activeMomentLinkedBeatIndex !== null && (
                    <button
                      type="button"
                      className="btn-secondary rw-detail-mc-btn"
                      onClick={() =>
                        handleReturnToStoryBeat(activeMomentLinkedBeatIndex)
                      }
                    >
                      <RotateCcw size={13} />
                      <span>
                        Return to Story Beat{' '}
                        {String(activeMomentLinkedBeatIndex + 1).padStart(
                          2,
                          '0',
                        )}
                      </span>
                    </button>
                  )}
                  {selectedCentreData && (
                    <button
                      type="button"
                      className="btn-secondary rw-detail-mc-btn"
                      onClick={() => onSelectMatch(selectedMatch)}
                    >
                      <span>Open Match Centre</span>
                      <ArrowRight size={14} />
                    </button>
                  )}
                </div>
              </aside>
            )}
          </div>
        )}
      </section>

      {/* ================================================================
          CHAPTER 05 – THE MOMENTUM SHIFT
         ================================================================ */}
      <section
        id="ch-05-momentum"
        data-rw-chapter="ch-05-momentum"
        className="rw-chapter rw-ch5-momentum"
        aria-label="Chapter 05: The Momentum Shift"
      >
        <header className="rw-chapter-header">
          <span className="rw-chapter-eyebrow">
            CHAPTER 05 · THE MOMENTUM SHIFT
          </span>
          <h2 className="rw-chapter-title">
            Phase Swings Across {report.summary.format} Innings
          </h2>
          <p className="rw-chapter-lead">
            Measured scoring-rate shifts, bowling strikes, lead swings, and
            chase inflection windows. Periods without sampled over-series data
            are never bridged as continuous lines.
          </p>
        </header>

        {momentumTracks.length === 0 ? (
          <div className="rw-missing-data-panel">
            <Activity size={18} />
            <div>
              <strong>Momentum Visualization Unavailable</strong>
              <p>
                No over-by-over or phase telemetry exists for this{' '}
                {report.dataQuality.provenance} fixture, so no momentum curve
                was synthesized.
              </p>
            </div>
          </div>
        ) : (
          <div className="rw-momentum-tracks">
            {momentumTracks.map((track) => (
              <MomentumTrackVisual
                key={track.inningsId}
                track={track}
                teamsById={teamsById}
              />
            ))}
          </div>
        )}
      </section>

      {/* ================================================================
          CHAPTER 06 – THE PERFORMERS
         ================================================================ */}
      <section
        id="ch-06-performers"
        data-rw-chapter="ch-06-performers"
        className="rw-chapter rw-ch6-performers"
        aria-label="Chapter 06: The Performers"
      >
        <header className="rw-chapter-header">
          <span className="rw-chapter-eyebrow">CHAPTER 06 · THE PERFORMERS</span>
          <h2 className="rw-chapter-title">
            Match-Defining Spells, Knocks &amp; Stands
          </h2>
          <p className="rw-chapter-lead">
            Performances verified directly from recorded batting cards, bowling
            figures, and fall-of-wicket partnerships.
          </p>
        </header>

        {!hasPerformerData ? (
          <div className="rw-missing-data-panel">
            <Award size={18} />
            <div>
              <strong>Player-Level Figures Unavailable</strong>
              <p>
                This summary-only match entry does not include individual
                batter, bowler, or partnership cards.
              </p>
            </div>
          </div>
        ) : (
          <div className="rw-performers-stage">
            <div className="rw-performers-top-grid">
              {report.highlights.bestBatting && (
                <article className="rw-performer-card rw-perf-reveal is-bat">
                  <div className="rw-hl-eyebrow">
                    <Award size={14} color="#38bdf8" />
                    <span>BEST BATTING</span>
                  </div>
                  <h3 className="rw-perf-name">
                    {report.highlights.bestBatting.name}
                  </h3>
                  <div className="rw-perf-figure tabular-nums">
                    {report.highlights.bestBatting.runs}
                    {report.highlights.bestBatting.isOut ? '' : '*'}
                    <span className="rw-perf-substat">
                      ({report.highlights.bestBatting.balls}b ·{' '}
                      {report.highlights.bestBatting.fours}×4 ·{' '}
                      {report.highlights.bestBatting.sixes}×6 · SR{' '}
                      {report.highlights.bestBatting.strikeRate})
                    </span>
                  </div>
                  <p className="rw-hl-reason">
                    {report.highlights.bestBatting.reason}
                  </p>
                </article>
              )}

              {report.highlights.bestBowling && (
                <article className="rw-performer-card rw-perf-reveal is-bowl">
                  <div className="rw-hl-eyebrow">
                    <Zap size={14} color="#14b8a6" />
                    <span>BEST BOWLING</span>
                  </div>
                  <h3 className="rw-perf-name">
                    {report.highlights.bestBowling.name}
                  </h3>
                  <div className="rw-perf-figure tabular-nums">
                    {report.highlights.bestBowling.wickets}/
                    {report.highlights.bestBowling.runs}
                    <span className="rw-perf-substat">
                      ({report.highlights.bestBowling.overs} ov ·{' '}
                      {report.highlights.bestBowling.maidens}M · Econ{' '}
                      {report.highlights.bestBowling.economy})
                    </span>
                  </div>
                  <p className="rw-hl-reason">
                    {report.highlights.bestBowling.reason}
                  </p>
                </article>
              )}
            </div>

            {report.highlights.importantPartnerships.length > 0 && (
              <div className="rw-partnerships-spread rw-perf-reveal">
                <div className="rw-hl-eyebrow">
                  <TrendingUp size={14} color="#f59e0b" />
                  <span>KEY PARTNERSHIPS</span>
                </div>
                <div className="rw-partnerships-grid">
                  {report.highlights.importantPartnerships
                    .slice(0, 4)
                    .map((p) => (
                      <div
                        key={`${p.inningsId}-w${p.wicketNumber}`}
                        className="rw-partnership-story-item"
                      >
                        <div className="rw-partnership-top">
                          <strong>
                            {p.batterOne} &amp; {p.batterTwo}
                          </strong>
                          <span className="rw-part-runs tabular-nums">
                            {p.totalRuns} ({p.totalBalls}b)
                          </span>
                        </div>
                        {p.shareOfInningsPct !== null && (
                          <div
                            className="rw-part-bar-track"
                            aria-label={`${p.shareOfInningsPct}% of innings total`}
                          >
                            <div
                              className="rw-part-bar-fill"
                              style={{
                                width: `${Math.min(100, Math.max(4, p.shareOfInningsPct))}%`,
                              }}
                            />
                          </div>
                        )}
                        <span className="rw-partnership-meta">
                          {p.inningsLabel} · {p.reason}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {(eventCounts.wickets > 0 ||
              eventCounts.sixes > 0 ||
              eventCounts.fours > 0) && (
              <div className="rw-event-dist-strip rw-perf-reveal tabular-nums">
                <div className="rw-dist-pill is-wicket">
                  <span>Sampled Wickets</span>
                  <strong>{eventCounts.wickets}</strong>
                </div>
                <div className="rw-dist-pill is-six">
                  <span>Sampled Sixes</span>
                  <strong>{eventCounts.sixes}</strong>
                </div>
                <div className="rw-dist-pill is-four">
                  <span>Sampled Fours</span>
                  <strong>{eventCounts.fours}</strong>
                </div>
              </div>
            )}

            {report.highlights.notableContributions.length > 0 && (
              <div className="rw-notables-row rw-perf-reveal">
                {report.highlights.notableContributions.map((c, idx) => (
                  <div
                    key={`${c.inningsId}-${c.name}-${idx}`}
                    className="rw-notable-chip"
                  >
                    <span className="rw-notable-kind">
                      {c.kind === 'batter' ? 'BAT' : 'BOWL'}
                    </span>
                    <strong>{c.name}</strong>
                    <span className="tabular-nums">{c.statLine}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ================================================================
          CHAPTER 07 – THE FINAL CHAPTER
         ================================================================ */}
      <section
        id="ch-07-finale"
        data-rw-chapter="ch-07-finale"
        className="rw-chapter rw-ch7-finale"
        aria-label="Chapter 07: The Final Chapter"
      >
        <div className="rw-finale-hero" data-rw-finale-stage="result">
          <span className="rw-chapter-eyebrow">CHAPTER 07 · THE FINAL CHAPTER</span>
          <h2 className="rw-finale-result-title">{report.summary.resultText}</h2>

          {report.summary.inningsSummaries.length > 0 && (
            <div className="rw-finale-scorecards tabular-nums">
              {report.summary.inningsSummaries.map((inn) => {
                const batTeam = teamsById[inn.battingTeamId];
                return (
                  <div key={inn.inningsId} className="rw-finale-score-pill">
                    <span>
                      {batTeam?.shortName ?? inn.battingTeamId.toUpperCase()} ·{' '}
                      {report.summary.format === 'TEST'
                        ? inn.inningsNumber <= 2
                          ? '1st'
                          : '2nd'
                        : `Inn ${inn.inningsNumber}`}
                    </span>
                    <strong>
                      {inn.runs}/{inn.wickets}
                      {inn.declared ? 'd' : ''}
                    </strong>
                    <span className="rw-inn-overs">{inn.overs} ov</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rw-finale-takeaway-grid" data-rw-finale-stage="takeaway">
          <div className="rw-finale-conclusion-box">
            <span className="rw-hl-eyebrow">
              <Sparkles size={13} />
              <span>
                {shownNarrative
                  ? 'AI MATCH CONCLUSION'
                  : 'DETERMINISTIC CLOSING TAKEAWAY'}
              </span>
            </span>
            <p className="rw-finale-conclusion-text">
              {shownNarrative?.conclusion ?? report.summary.storyOverview}
            </p>
          </div>

          {report.turningPoints[0] && (
            <div className="rw-finale-tp-box">
              <span className="rw-hl-eyebrow">
                <Flame size={13} color="#f97316" />
                <span>DECISIVE KEY TAKEAWAY</span>
              </span>
              <strong>{report.turningPoints[0].title}</strong>
              <p>{report.turningPoints[0].significanceReason}</p>
            </div>
          )}
        </div>

        <div className="rw-finale-actions" data-rw-finale-stage="actions">
          <button
            type="button"
            className="btn-primary rw-generate-btn"
            onClick={() => onSelectMatch(selectedMatch)}
          >
            <span>Open Match Centre</span>
            <ArrowRight size={15} />
          </button>

          <button
            type="button"
            className="mc-mode-btn"
            onClick={() => handleJumpToChapter('ch-01-opening')}
          >
            <RotateCcw size={14} />
            <span>Replay Story From Top</span>
          </button>
        </div>

        {completedMatches.length > 1 && (
          <div className="rw-finale-next-matches" data-rw-finale-stage="switch">
            <span className="rw-selector-label">
              Explore Another Completed Match Rewind
            </span>
            <div className="rw-match-selector-strip">
              {completedMatches.map((m) => {
                const hTeam = teamsById[m.homeTeamId];
                const aTeam = teamsById[m.awayTeamId];
                const isSelected = m.id === selectedMatch.id;
                return (
                  <button
                    key={`finale-${m.id}`}
                    type="button"
                    className={`rw-match-chip ${isSelected ? 'active' : ''}`}
                    onClick={() => handleSelectCompletedMatch(m.id, true)}
                  >
                    <span className="rw-match-chip-top">
                      <strong>
                        {hTeam?.shortName ?? m.homeTeamId} vs{' '}
                        {aTeam?.shortName ?? m.awayTeamId}
                      </strong>
                      <span className="rw-format-tag">{m.format}</span>
                    </span>
                    <span className="rw-match-chip-result">{m.statusText}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact Expandable Data Integrity Report */}
        <div
          className={`rw-integrity-card status-${integrityReport.status}`}
          data-rw-finale-stage="integrity"
          aria-label="Rewind Data Integrity Report"
        >
          <div className="rw-integrity-header">
            <div className="rw-integrity-title-group">
              <div className="rw-integrity-title-row">
                <History size={15} />
                <h3>Data Integrity Report</h3>
                <span className={`rw-integrity-status-pill status-${integrityReport.status}`}>
                  {integrityReport.statusLabel}
                </span>
              </div>
              <p className="rw-integrity-explanation">
                {integrityReport.explanation}
              </p>
            </div>

            {integrityReport.totalDisclosureCount > 0 && (
              <button
                type="button"
                className="btn-secondary rw-integrity-toggle-btn"
                aria-expanded={isIntegrityExpanded}
                aria-controls="rw-integrity-details"
                onClick={() => setIsIntegrityExpanded((prev) => !prev)}
              >
                <span>
                  {isIntegrityExpanded
                    ? 'Hide Details'
                    : `Inspect ${integrityReport.totalDisclosureCount} Disclosure${
                        integrityReport.totalDisclosureCount === 1 ? '' : 's'
                      }`}
                </span>
                <ChevronDown
                  size={14}
                  className={`rw-integrity-chevron ${
                    isIntegrityExpanded ? 'is-open' : ''
                  }`}
                />
              </button>
            )}
          </div>

          <div className="rw-integrity-metrics tabular-nums">
            <div className="rw-integrity-metric">
              <span className="rw-fact-k">Provenance</span>
              <strong>{integrityReport.provenanceLabel}</strong>
            </div>
            <div className="rw-integrity-metric">
              <span className="rw-fact-k">Scorecard Consistency</span>
              <strong>{integrityReport.scorecardConsistencyStatus}</strong>
            </div>
            <div className="rw-integrity-metric">
              <span className="rw-fact-k">Commentary &amp; Overs</span>
              <strong>{integrityReport.sampledVsTotalOvers}</strong>
              <span className="rw-integrity-sub">{integrityReport.commentaryCoverageLabel}</span>
            </div>
            <div className="rw-integrity-metric">
              <span className="rw-fact-k">Discrepancies</span>
              <strong>{integrityReport.discrepancyCount}</strong>
            </div>
          </div>

          {isIntegrityExpanded && integrityReport.totalDisclosureCount > 0 && (
            <div
              id="rw-integrity-details"
              className="rw-integrity-details"
            >
              <ul className="pb-disclosure-list">
                {integrityReport.aiDisclosure && (
                  <li>
                    <Info size={12} />
                    <span>{integrityReport.aiDisclosure}</span>
                  </li>
                )}
                {integrityReport.conflicts.map((item) => (
                  <li key={`conf-${item}`}>
                    <AlertTriangle size={12} />
                    <span>Conflict: {item}</span>
                  </li>
                ))}
                {integrityReport.limitations.map((item) => (
                  <li key={`lim-${item}`}>
                    <ShieldAlert size={12} />
                    <span>{item}</span>
                  </li>
                ))}
                {integrityReport.unsupportedClaims.map((item) => (
                  <li key={`unsup-${item}`}>
                    <Info size={12} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
