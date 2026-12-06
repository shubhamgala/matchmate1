import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import gsap from 'gsap';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Heart,
  Info,
  Loader2,
  MapPin,
  Radar,
  Radio,
  RefreshCw,
  Send,
  Siren,
  Sparkles,
} from 'lucide-react';
import type {
  ExplanationMode,
  Match,
  MatchCentreData,
  MatchFormat,
  Team,
} from '../../types/cricket';
import type { MatchContext } from '../../services/matchContextBuilder';
import { buildMatchContext } from '../../services/matchContextBuilder';
import { MatchRewindPage } from '../rewind/MatchRewindPage';
import {
  AiApiError,
  askMatchAi,
  type AskMatchAiResponse,
} from '../../services/aiApi';
import {
  analyzeWorthItMatch,
  rankMatchesForRadar,
  type WorthItAlertSeverity,
  type WorthItIndexKind,
  type WorthItMatchAnalysis,
  type WorthItScoreComponent,
  type WorthItTensionLevel,
} from '../../services/worthItRadar';
import { TeamLogo } from '../common/TeamLogo';
import {
  getRadarHeatTier,
  RadarScoreGauge,
} from '../radar/RadarScoreGauge';
import {
  extractVerifiedPlaybackEvents,
  RadarEventEffect,
} from '../radar/RadarEventEffect';
import {
  useRadarScrollSystem,
  useViewportVisibilityPause,
} from '../../hooks/useRadarScrollSystem';
import { FavouriteTeamsSection } from '../dashboard/FavouriteTeamsSection';
import { MatchSection } from '../matches/MatchSection';

interface LiveMatchesViewProps {
  liveMatches: Match[];
  teamsById: Record<string, Team>;
  followedTeamIds: string[];
  radarAnalysesById?: Record<string, WorthItMatchAnalysis>;
  onSelectMatch: (match: Match) => void;
}

export function LiveMatchesView({
  liveMatches,
  teamsById,
  followedTeamIds,
  radarAnalysesById,
  onSelectMatch,
}: LiveMatchesViewProps) {
  const [formatFilter, setFormatFilter] = useState<'ALL' | MatchFormat>('ALL');
  const [onlyFollowed, setOnlyFollowed] = useState(false);

  const filtered = liveMatches.filter((match) => {
    const matchesFormat = formatFilter === 'ALL' || match.format === formatFilter;
    const matchesFollowed =
      !onlyFollowed ||
      followedTeamIds.includes(match.homeTeamId) ||
      followedTeamIds.includes(match.awayTeamId);
    return matchesFormat && matchesFollowed;
  });

  const formats: ('ALL' | MatchFormat)[] = ['ALL', 'TEST', 'ODI', 'T20I', 'T20'];

  return (
    <>
      <div className="view-hero-card">
        <div>
          <h1 className="view-hero-title">Live Matches</h1>
          <p className="view-hero-desc">
            In-progress sample scorecards, crease indicators, and chase equations from curated Phase 1 mock fixtures.
          </p>
        </div>
        <div className="filter-pills">
          {formats.map((format) => (
            <button
              key={format}
              type="button"
              className={`filter-pill ${formatFilter === format ? 'active' : ''}`}
              onClick={() => setFormatFilter(format)}
            >
              {format === 'ALL' ? 'All Formats' : format}
            </button>
          ))}
          <button
            type="button"
            className={`filter-pill ${onlyFollowed ? 'active' : ''}`}
            onClick={() => setOnlyFollowed((prev) => !prev)}
          >
            Followed Teams Only
          </button>
        </div>
      </div>

      <MatchSection
        id="live-view-section"
        title="Active Match Center"
        subtitle="Click any fixture to inspect full innings details"
        variant="live"
        icon={<Radio size={16} />}
        matches={filtered}
        teamsById={teamsById}
        followedTeamIds={followedTeamIds}
        radarAnalysesById={radarAnalysesById}
        onSelectMatch={onSelectMatch}
        emptyMessage="No live matches match the selected format or team filter."
      />
    </>
  );
}

interface FollowingViewProps {
  teams: Team[];
  matches: Match[];
  teamsById: Record<string, Team>;
  followedTeamIds: string[];
  radarAnalysesById?: Record<string, WorthItMatchAnalysis>;
  onToggleFollow: (teamId: string) => void;
  onSelectMatch: (match: Match) => void;
}

export function FollowingView({
  teams,
  matches,
  teamsById,
  followedTeamIds,
  radarAnalysesById,
  onToggleFollow,
  onSelectMatch,
}: FollowingViewProps) {
  const followedMatches = matches.filter(
    (match) =>
      followedTeamIds.includes(match.homeTeamId) ||
      followedTeamIds.includes(match.awayTeamId),
  );

  return (
    <>
      <div className="view-hero-card">
        <div>
          <h1 className="view-hero-title">Following Feed</h1>
          <p className="view-hero-desc">
            Manage your favourite squads and view every live, upcoming, and completed match they feature in.
          </p>
        </div>
        <span className="phase-badge tabular-nums">
          <Heart size={14} />
          {followedTeamIds.length} Teams Followed
        </span>
      </div>

      <FavouriteTeamsSection
        teams={teams}
        matches={matches}
        teamsById={teamsById}
        followedTeamIds={followedTeamIds}
        onToggleFollow={onToggleFollow}
        title="Manage Squads"
        subtitle="Toggle teams below to update your personalized match feed immediately"
      />

      <MatchSection
        id="following-matches-section"
        title="Your Teams in Action"
        subtitle="Sorted across live, upcoming, and recent results"
        variant="live"
        icon={<Heart size={16} />}
        matches={followedMatches}
        teamsById={teamsById}
        followedTeamIds={followedTeamIds}
        radarAnalysesById={radarAnalysesById}
        onSelectMatch={onSelectMatch}
        emptyMessage="Follow at least one team above to populate your personalized match feed."
      />
    </>
  );
}

interface RadarAndRewindViewProps {
  matches: Match[];
  centreDataById?: Record<string, MatchCentreData>;
  teamsById: Record<string, Team>;
  onSelectMatch: (match: Match) => void;
}

export interface WorthItRadarViewProps {
  matches: Match[];
  centreDataById?: Partial<Record<string, MatchCentreData>>;
  teamsById: Record<string, Team>;
  analysesById?: Record<string, WorthItMatchAnalysis>;
  onSelectMatch: (match: Match) => void;
}

const INDEX_KIND_LABELS: Record<WorthItIndexKind, string> = {
  'live-excitement': 'Live Excitement',
  'pre-match-anticipation': 'Pre-Match Anticipation',
  'completed-replay': 'Completed Replay',
};

const TENSION_CLASS_MAP: Record<WorthItTensionLevel, string> = {
  'Knife-Edge': 'knife-edge',
  'High Tension': 'high-tension',
  Building: 'building',
  Calm: 'calm',
};

const RADAR_DATASET_LABELS: Record<WorthItMatchAnalysis['dataBasis']['datasetSource'], string> = {
  'authored-sample': 'Authored Sample',
  'synthetic-summary': 'Summary-Derived Sample',
  'match-summary-only': 'Summary Only (No Centre Data)',
};

function radarPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function renderAlertSeverityIcon(severity: WorthItAlertSeverity) {
  if (severity === 'high') return <Siren size={13} aria-hidden="true" />;
  if (severity === 'medium') return <AlertTriangle size={13} aria-hidden="true" />;
  return <Info size={13} aria-hidden="true" />;
}

interface RadarBreakdownPanelProps {
  components: WorthItScoreComponent[];
  tensionLevel: WorthItTensionLevel;
}

function RadarBreakdownPanel({
  components,
  tensionLevel,
}: RadarBreakdownPanelProps) {
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = listRef.current;
    if (!container || radarPrefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.radar-comp-bar-fill',
        { scaleX: 0 },
        {
          scaleX: 1,
          duration: 0.45,
          stagger: 0.045,
          ease: 'power2.out',
          clearProps: 'transform',
        },
      );
    }, container);

    return () => ctx.revert();
  }, [components]);

  return (
    <div ref={listRef} className="radar-breakdown-list">
      {components.map((component) => {
        const pct =
          component.maxScore > 0
            ? Math.min(100, Math.max(0, (component.score / component.maxScore) * 100))
            : 0;

        return (
          <div key={component.key} className="radar-breakdown-row">
            <div className="radar-breakdown-head">
              <span>{component.label}</span>
              <span className="radar-breakdown-score tabular-nums">
                {component.score} / {component.maxScore}
              </span>
            </div>
            <div className="radar-comp-bar-track" aria-hidden="true">
              <div
                className={`radar-comp-bar-fill ${TENSION_CLASS_MAP[tensionLevel]}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="radar-breakdown-detail">{component.detail}</span>
          </div>
        );
      })}
    </div>
  );
}

function buildHeroHeadline(
  match: Match,
  homeShort: string,
  awayShort: string,
): string {
  if (match.status === 'live' && match.target) {
    const chaseMatch = /need\s+(\d+\s+runs?\s+from\s+\d+\s+balls)/i.exec(
      match.statusText,
    );
    if (chaseMatch) {
      return `${homeShort} vs ${awayShort}: ${chaseMatch[1].toUpperCase()}`;
    }
  }
  return `${homeShort} vs ${awayShort}: ${match.worthItTag.toUpperCase()}`;
}

function getCardShortSituation(
  match: Match,
  analysis: WorthItMatchAnalysis,
): string {
  if (match.status === 'upcoming') {
    return `${match.displayDate} · ${match.displayTime} · ${match.venue}`;
  }
  if (match.status === 'completed') {
    return match.statusText;
  }
  if (match.target && match.requiredRunRate) {
    return `${match.statusText} · Target ${match.target} · RRR ${match.requiredRunRate}`;
  }
  return analysis.tension.summary;
}

function getCardShortExplanation(
  match: Match,
  analysis: WorthItMatchAnalysis,
): string {
  if (match.status === 'upcoming') {
    return match.aiSnapshot;
  }
  if (match.status === 'completed') {
    return analysis.momentum.summary === match.statusText
      ? match.aiSnapshot
      : analysis.momentum.summary;
  }
  return analysis.momentum.summary;
}

interface RadarExpandableDetailsProps {
  matchId: string;
  analysis: WorthItMatchAnalysis;
}

function RadarExpandableDetails({
  matchId,
  analysis,
}: RadarExpandableDetailsProps) {
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = drawerRef.current;
    if (!el || radarPrefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0, y: -6 },
        {
          opacity: 1,
          y: 0,
          duration: 0.24,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        },
      );
    }, el);

    return () => ctx.revert();
  }, [matchId]);

  const conflictIssues = analysis.dataBasis.issues.filter(
    (issue) => issue.category === 'summary-scorecard-conflict',
  );
  const arithmeticIssues = analysis.dataBasis.issues.filter(
    (issue) => issue.category === 'internal-arithmetic-inconsistency',
  );
  const incompleteIssues = analysis.dataBasis.issues.filter(
    (issue) => issue.category === 'incomplete-data',
  );

  return (
    <div
      ref={drawerRef}
      id={`radar-details-${matchId}`}
      className="radar-details-drawer"
    >
      <div className="radar-detail-section">
        <div className="radar-subsection-title">
          Score Breakdown ({analysis.breakdown.totalScore}/100)
        </div>
        <RadarBreakdownPanel
          components={analysis.breakdown.components}
          tensionLevel={analysis.tension.level}
        />
      </div>

      <div className="radar-detail-section">
        <div className="radar-subsection-title">Momentum &amp; Context</div>
        <p className="radar-detail-copy">
          <strong>{analysis.momentum.advantageLabel}:</strong>{' '}
          {analysis.momentum.summary}
        </p>
      </div>

      {analysis.keyMoments.length > 0 && (
        <div className="radar-detail-section">
          <div className="radar-subsection-title">
            <Flame size={12} aria-hidden="true" />
            <span>Key Moments</span>
          </div>
          <div className="radar-moments-list">
            {analysis.keyMoments.slice(0, 3).map((moment) => (
              <div key={moment.id} className="radar-moment-item">
                <strong>{moment.title}:</strong> {moment.detail}
              </div>
            ))}
          </div>
        </div>
      )}

      {analysis.alerts.length > 0 && (
        <div className="radar-detail-section">
          <div className="radar-subsection-title">
            <Siren size={12} aria-hidden="true" />
            <span>Radar Alerts ({analysis.alerts.length})</span>
          </div>
          <div className="radar-alerts-list">
            {analysis.alerts.map((alert) => (
              <div
                key={alert.id}
                className={`radar-alert-item ${alert.severity}`}
              >
                <div className="radar-alert-head">
                  <span className="radar-alert-title-wrap">
                    {renderAlertSeverityIcon(alert.severity)}
                    <span>{alert.title}</span>
                  </span>
                  <span className={`radar-severity-tag ${alert.severity}`}>
                    {alert.severity}
                  </span>
                </div>
                <span className="radar-alert-detail">{alert.detail}</span>
                {alert.triggerMetric && (
                  <div className="radar-alert-trigger-row">
                    <code className="radar-trigger-chip">
                      {alert.triggerMetric}
                    </code>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="radar-detail-section radar-detail-quality">
        <div className="radar-subsection-title">Data Quality &amp; Basis</div>
        <div className="radar-issue-badges">
          {analysis.dataBasis.isSimulatedData && (
            <span className="radar-issue-pill">
              Simulated · {RADAR_DATASET_LABELS[analysis.dataBasis.datasetSource]} (Not live tracking)
            </span>
          )}
          {analysis.dataBasis.hasSummaryScorecardConflict && (
            <span className="radar-issue-pill conflict">
              Summary vs. Scorecard Conflict
            </span>
          )}
          {analysis.dataBasis.hasInternalArithmeticInconsistency && (
            <span className="radar-issue-pill arithmetic">
              Arithmetic Inconsistency
            </span>
          )}
          {analysis.dataBasis.hasIncompleteData && (
            <span className="radar-issue-pill incomplete">
              Incomplete Telemetry
            </span>
          )}
        </div>
        {conflictIssues.map((issue, idx) => (
          <span key={`c-${idx}`} className="radar-issue-note">
            {issue.message}
          </span>
        ))}
        {arithmeticIssues.slice(0, 2).map((issue, idx) => (
          <span key={`a-${idx}`} className="radar-issue-note">
            {issue.message}
          </span>
        ))}
        {incompleteIssues.length > 0 && (
          <span className="radar-issue-note">
            {incompleteIssues[incompleteIssues.length - 1].message}
          </span>
        )}
      </div>
    </div>
  );
}

export function WorthItRadarView({
  matches,
  centreDataById,
  teamsById,
  analysesById,
  onSelectMatch,
}: WorthItRadarViewProps) {
  const radarRootRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const progressFillRef = useRef<HTMLDivElement | null>(null);
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});
  const [selectedPlaybackIndex, setSelectedPlaybackIndex] = useState<number | null>(null);
  const [playbackTriggerKey, setPlaybackTriggerKey] = useState<number>(0);

  const isAmbientPaused = useViewportVisibilityPause(heroRef);

  const matchesById = useMemo<Record<string, Match>>(
    () => Object.fromEntries(matches.map((match) => [match.id, match])),
    [matches],
  );

  const { liveAnalyses, upcomingAnalyses, completedAnalyses } = useMemo(() => {
    const computed = matches.map(
      (match) =>
        analysesById?.[match.id] ??
        analyzeWorthItMatch(match, centreDataById?.[match.id], teamsById),
    );

    return {
      liveAnalyses: rankMatchesForRadar(
        computed.filter((a) => a.indexKind === 'live-excitement'),
      ),
      upcomingAnalyses: rankMatchesForRadar(
        computed.filter((a) => a.indexKind === 'pre-match-anticipation'),
      ),
      completedAnalyses: rankMatchesForRadar(
        computed.filter((a) => a.indexKind === 'completed-replay'),
      ),
    };
  }, [matches, centreDataById, teamsById, analysesById]);

  const featuredAnalysis = liveAnalyses[0] ?? upcomingAnalyses[0] ?? null;
  const featuredMatch = featuredAnalysis
    ? matchesById[featuredAnalysis.matchId]
    : undefined;
  const featuredHeatTier = featuredAnalysis
    ? getRadarHeatTier(
        featuredAnalysis.excitementScore,
        featuredAnalysis.status === 'live',
      )
    : 'heat-static';

  const playbackEvents = useMemo(
    () =>
      extractVerifiedPlaybackEvents(
        featuredMatch,
        featuredMatch ? centreDataById?.[featuredMatch.id] : undefined,
        teamsById,
      ),
    [featuredMatch, centreDataById, teamsById],
  );

  const activePlaybackEvent =
    selectedPlaybackIndex !== null
      ? playbackEvents[selectedPlaybackIndex] ?? null
      : null;

  const activatePlaybackEvent = (index: number | null) => {
    setSelectedPlaybackIndex(index);
    if (index !== null) {
      setPlaybackTriggerKey((prev) => prev + 1);
    }
  };

  const stepPlayback = (direction: -1 | 1) => {
    if (playbackEvents.length === 0) return;
    const nextIndex =
      selectedPlaybackIndex === null
        ? direction === 1
          ? 0
          : playbackEvents.length - 1
        : (selectedPlaybackIndex + direction + playbackEvents.length) %
          playbackEvents.length;
    activatePlaybackEvent(nextIndex);
  };

  const toggleDetails = (matchId: string) => {
    setExpandedDetails((prev) => ({
      ...prev,
      [matchId]: !prev[matchId],
    }));
  };

  const structureKey = useMemo(
    () =>
      [
        liveAnalyses.map((a) => a.matchId).join(','),
        upcomingAnalyses.map((a) => a.matchId).join(','),
        completedAnalyses.map((a) => a.matchId).join(','),
      ].join('|'),
    [liveAnalyses, upcomingAnalyses, completedAnalyses],
  );

  const layoutRefreshKey = useMemo(
    () =>
      Object.entries(expandedDetails)
        .filter(([, open]) => open)
        .map(([id]) => id)
        .sort()
        .join(',') + `|${selectedPlaybackIndex ?? 'none'}`,
    [expandedDetails, selectedPlaybackIndex],
  );

  useRadarScrollSystem({
    rootRef: radarRootRef,
    progressFillRef,
    structureKey,
    layoutRefreshKey,
  });

  const scrollToSection = (sectionId: string) => {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(sectionId);
    if (!el) return;
    el.scrollIntoView({
      behavior: radarPrefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const sections: {
    id: string;
    title: string;
    subtitle: string;
    variant: Match['status'];
    icon: ReactNode;
    items: WorthItMatchAnalysis[];
    emptyMessage: string;
  }[] = [
    {
      id: 'radar-live-section',
      title: 'Live Excitement',
      subtitle: 'In-play match intensity ranked by deterministic chase, session & wicket pressure',
      variant: 'live',
      icon: <Radio size={16} />,
      items: liveAnalyses,
      emptyMessage: 'No live matches available right now.',
    },
    {
      id: 'radar-upcoming-section',
      title: 'Pre-Match Anticipation',
      subtitle: 'Pre-toss form, head-to-head parity & stakes preview (separate from live tension)',
      variant: 'upcoming',
      icon: <CalendarClock size={16} />,
      items: upcomingAnalyses,
      emptyMessage: 'No upcoming fixtures available.',
    },
    {
      id: 'radar-completed-section',
      title: 'Completed Replay',
      subtitle: 'Finished matches ranked by margin closeness and momentum swings',
      variant: 'completed',
      icon: <CheckCircle2 size={16} />,
      items: completedAnalyses,
      emptyMessage: 'No completed fixtures available.',
    },
  ];

  const featuredHome = featuredMatch
    ? teamsById[featuredMatch.homeTeamId]
    : undefined;
  const featuredAway = featuredMatch
    ? teamsById[featuredMatch.awayTeamId]
    : undefined;
  const featuredHomeShort =
    featuredHome?.shortName ?? featuredMatch?.homeTeamId.toUpperCase() ?? 'HOME';
  const featuredAwayShort =
    featuredAway?.shortName ?? featuredMatch?.awayTeamId.toUpperCase() ?? 'AWAY';

  return (
    <div ref={radarRootRef} className="radar-page">
      <div className="radar-scroll-progress-wrap" aria-hidden="true">
        <div
          ref={progressFillRef}
          className={`radar-scroll-progress-fill ${featuredHeatTier}`}
        />
      </div>

      <header className="radar-identity-bar" aria-label="Worth-It Radar header">
        <div className="radar-identity-left">
          <div className="radar-hero-kicker">
            <Radar size={14} />
            <span>MATCHMATE BROADCAST RADAR</span>
          </div>
          <h1 className="radar-hero-title">WORTH-IT RADAR</h1>
        </div>

        <div className="radar-identity-right">
          <div className="radar-cat-pills" role="navigation" aria-label="Jump to Radar category">
            <button
              type="button"
              className="radar-cat-jump live"
              onClick={() => scrollToSection('radar-live-section')}
            >
              Live <strong className="tabular-nums">{liveAnalyses.length}</strong>
            </button>
            <button
              type="button"
              className="radar-cat-jump upcoming"
              onClick={() => scrollToSection('radar-upcoming-section')}
            >
              Upcoming <strong className="tabular-nums">{upcomingAnalyses.length}</strong>
            </button>
            <button
              type="button"
              className="radar-cat-jump completed"
              onClick={() => scrollToSection('radar-completed-section')}
            >
              Completed <strong className="tabular-nums">{completedAnalyses.length}</strong>
            </button>
          </div>
          <span className="radar-sim-tag">
            <Sparkles size={12} />
            Simulated Sample Telemetry
          </span>
        </div>
      </header>

      {featuredMatch && featuredAnalysis && (
        <section
          ref={heroRef}
          className={`radar-cinema-hero ${TENSION_CLASS_MAP[featuredAnalysis.tension.level]} ${featuredHeatTier} ${
            isAmbientPaused ? 'is-paused' : ''
          }`}
          aria-label="Featured Live Match Spotlight"
          data-heat-tier={featuredHeatTier}
        >
          <div
            className="radar-stadium-lights radar-parallax-lights"
            aria-hidden="true"
          />
          <div
            className={`radar-stadium-sweep ${featuredHeatTier}`}
            aria-hidden="true"
          />
          <div className="radar-stadium-arc" aria-hidden="true">
            <svg viewBox="0 0 1200 340" preserveAspectRatio="none">
              <ellipse
                cx="600"
                cy="330"
                rx="560"
                ry="190"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeDasharray="6 10"
              />
              <ellipse
                cx="600"
                cy="330"
                rx="320"
                ry="108"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.9"
              />
              <rect
                x="568"
                y="246"
                width="64"
                height="90"
                rx="6"
                fill="none"
                stroke="currentColor"
                strokeWidth="0.9"
              />
            </svg>
          </div>
          <div
            className={`radar-tension-aura ${featuredHeatTier}`}
            aria-hidden="true"
          />

          <div className="radar-cinema-grid">
            <div className="radar-cinema-content">
              <div data-hero-stage="headline">
                <div className="radar-cinema-eyebrow">
                  {featuredMatch.status === 'live' ? (
                    <span className="live-badge">
                      <span className="live-dot" aria-hidden="true" />
                      Live Broadcast Pick
                    </span>
                  ) : (
                    <span className="status-pill upcoming">Featured Preview</span>
                  )}
                  {featuredMatch.status === 'live' &&
                    featuredAnalysis.excitementScore >= 60 && (
                      <span className={`radar-heat-mode-pill ${featuredHeatTier}`}>
                        MATCHMATE HEAT MODE
                      </span>
                    )}
                  <span className={`format-badge ${featuredMatch.format}`}>
                    {featuredMatch.format}
                  </span>
                  <span className="radar-cinema-series">
                    {featuredMatch.series} · {featuredMatch.venue}
                  </span>
                </div>

                <h2 className="radar-cinema-headline">
                  {buildHeroHeadline(
                    featuredMatch,
                    featuredHomeShort,
                    featuredAwayShort,
                  )}
                </h2>
              </div>

              <div data-hero-stage="scoreboard">
                <div className="radar-cinema-scoreboard">
                  {featuredMatch.innings.length > 0 ? (
                    featuredMatch.innings.map((inn, idx) => {
                      const team = teamsById[inn.teamId];
                      const teamName = team?.name ?? inn.teamId.toUpperCase();
                      return (
                        <div
                          key={`${inn.teamId}-${idx}`}
                          className={`radar-cinema-team-score ${
                            inn.isBatting ? 'is-batting' : 'is-completed'
                          }`}
                        >
                          <div className="radar-cinema-team-id">
                            {team && <TeamLogo team={team} size="md" />}
                            <span>{teamName}</span>
                          </div>
                          <div className="radar-cinema-runs tabular-nums">
                            <span className="radar-oversized-score">
                              {inn.runs}/{inn.wickets}
                            </span>
                            <span className="radar-cinema-overs">
                              ({inn.overs} ov{inn.runRate ? ` · RR ${inn.runRate}` : ''})
                            </span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="radar-cinema-matchup-names">
                      {featuredHome && <TeamLogo team={featuredHome} size="md" />}
                      <span>
                        {featuredHome?.name ?? featuredHomeShort} vs{' '}
                        {featuredAway?.name ?? featuredAwayShort}
                      </span>
                      {featuredAway && <TeamLogo team={featuredAway} size="md" />}
                    </div>
                  )}
                </div>

                {featuredMatch.target && featuredMatch.requiredRunRate && (
                  <div className="radar-cinema-equation tabular-nums">
                    <span>{featuredMatch.statusText}</span>
                    <span className="radar-equation-divider" aria-hidden="true">
                      ·
                    </span>
                    <span>Target {featuredMatch.target}</span>
                    <span className="radar-equation-divider" aria-hidden="true">
                      ·
                    </span>
                    <span>RRR {featuredMatch.requiredRunRate}</span>
                  </div>
                )}
              </div>

              <div data-hero-stage="actions">
                <p className="radar-cinema-insight">
                  {featuredAnalysis.tension.summary}
                </p>

                <div className="radar-cinema-footer">
                  <div className="radar-cinema-badges">
                    <span
                      className={`radar-tension-pill ${
                        TENSION_CLASS_MAP[featuredAnalysis.tension.level]
                      }`}
                    >
                      {featuredAnalysis.tension.level}
                    </span>
                    <span className="radar-momentum-chip">
                      {featuredAnalysis.momentum.advantageLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn-primary radar-cinema-cta"
                    onClick={() => onSelectMatch(featuredMatch)}
                  >
                    <span>Open Match Centre</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </div>

            <div className="radar-cinema-gauge-stage" data-hero-stage="reactor">
              <RadarScoreGauge
                score={featuredAnalysis.excitementScore}
                tensionLevel={featuredAnalysis.tension.level}
                categoryLabel={INDEX_KIND_LABELS[featuredAnalysis.indexKind]}
                scoreLabel={featuredAnalysis.scoreLabel}
                size="hero"
                isLive={featuredMatch.status === 'live'}
                isPaused={isAmbientPaused}
              />
            </div>
          </div>

          {playbackEvents.length > 0 && (
            <div className="radar-demo-playback">
              <div className="radar-demo-playback-head">
                <div className="radar-demo-label-group">
                  <span className="radar-demo-badge">
                    <Sparkles size={11} aria-hidden="true" />
                    <span>DEMO SIMULATION</span>
                  </span>
                  <span className="radar-demo-subtitle">
                    Verified sample deliveries &amp; 50+ stands ({featuredHomeShort} vs {featuredAwayShort})
                  </span>
                </div>

                <div className="radar-demo-step-btns">
                  <button
                    type="button"
                    className="radar-details-btn"
                    onClick={() => stepPlayback(-1)}
                  >
                    Prev Event
                  </button>
                  <button
                    type="button"
                    className="radar-details-btn"
                    onClick={() => stepPlayback(1)}
                  >
                    Next Event
                  </button>
                  {activePlaybackEvent && (
                    <button
                      type="button"
                      className="radar-details-btn"
                      onClick={() => activatePlaybackEvent(null)}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="radar-demo-chips" role="list" aria-label="Sample verified cricket events">
                {playbackEvents.slice(0, 8).map((ev, idx) => (
                  <button
                    key={ev.id}
                    type="button"
                    className={`radar-demo-chip fx-${ev.kind} ${
                      selectedPlaybackIndex === idx ? 'active' : ''
                    }`}
                    onClick={() => activatePlaybackEvent(idx)}
                  >
                    {ev.ballOrOver ? `${ev.ballOrOver} · ` : ''}
                    {ev.label}
                  </button>
                ))}
              </div>

              <RadarEventEffect
                event={activePlaybackEvent}
                triggerKey={playbackTriggerKey}
              />
            </div>
          )}
        </section>
      )}

      <div className="radar-sections-stack">
        {sections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="radar-section-block"
            aria-labelledby={`${section.id}-heading`}
          >
            <div className="section-header">
              <div className="section-title-group">
                <span className={`section-icon-wrap ${section.variant}`}>
                  {section.icon}
                </span>
                <h2 id={`${section.id}-heading`} className="section-title">
                  {section.title}
                </h2>
                <span className="section-count tabular-nums">
                  {section.items.length}
                </span>
              </div>
              <p className="section-subtitle">{section.subtitle}</p>
            </div>

            {section.items.length === 0 ? (
              <div className="empty-state">
                <p>{section.emptyMessage}</p>
              </div>
            ) : (
              <div className="radar-cinema-grid-list">
                {section.items.map((analysis) => {
                  const match = matchesById[analysis.matchId];
                  if (!match) return null;

                  const home = teamsById[match.homeTeamId];
                  const away = teamsById[match.awayTeamId];
                  const homeName = home?.name ?? match.homeTeamId.toUpperCase();
                  const awayName = away?.name ?? match.awayTeamId.toUpperCase();
                  const isExpanded = Boolean(expandedDetails[match.id]);

                  return (
                    <article
                      key={match.id}
                      className={`radar-cinema-card ${TENSION_CLASS_MAP[analysis.tension.level]} ${match.status} ${getRadarHeatTier(analysis.excitementScore, match.status === 'live')}`}
                      data-match-id={match.id}
                      data-index-kind={analysis.indexKind}
                    >
                      <div className="radar-cinema-card-body">
                        <button
                          type="button"
                          className="radar-card-nav-btn"
                          onClick={() => onSelectMatch(match)}
                          aria-label={`Open Match Centre for ${homeName} vs ${awayName}`}
                        >
                          <div className="radar-card-header-line">
                            <div className="radar-meta-badges">
                              {match.status === 'live' && (
                                <span className="live-badge">
                                  <span className="live-dot" aria-hidden="true" />
                                  In Play
                                </span>
                              )}
                              {match.status === 'upcoming' && (
                                <span className="status-pill upcoming">
                                  Upcoming
                                </span>
                              )}
                              {match.status === 'completed' && (
                                <span className="status-pill completed">
                                  Final
                                </span>
                              )}
                              <span className={`format-badge ${match.format}`}>
                                {match.format}
                              </span>
                              <span
                                className={`radar-category-pill ${analysis.indexKind}`}
                              >
                                {INDEX_KIND_LABELS[analysis.indexKind]}
                              </span>
                            </div>

                            {analysis.alerts.length > 0 && (
                              <span className="radar-alert-count-pill tabular-nums">
                                {analysis.alerts.length}{' '}
                                {analysis.alerts.length === 1 ? 'Alert' : 'Alerts'}
                              </span>
                            )}
                          </div>

                          <div className="radar-cinema-card-split">
                            <div className="radar-cinema-card-info">
                              <h3 className="radar-card-matchup-title">
                                {home && <TeamLogo team={home} size="sm" />}
                                <span>
                                  {homeName} vs {awayName}
                                </span>
                                {away && <TeamLogo team={away} size="sm" />}
                              </h3>

                              {match.innings.length > 0 ? (
                                <div className="radar-card-scoreline tabular-nums">
                                  {match.innings.map((inn, idx) => {
                                    const team = teamsById[inn.teamId];
                                    return (
                                      <span
                                        key={`${inn.teamId}-${idx}`}
                                        className={`radar-card-innings-score ${
                                          inn.isBatting ? 'is-batting' : ''
                                        }`}
                                      >
                                        {team?.shortName ??
                                          inn.teamId.toUpperCase()}{' '}
                                        <strong>
                                          {inn.runs}/{inn.wickets}
                                        </strong>{' '}
                                        <span className="radar-card-overs">
                                          ({inn.overs})
                                        </span>
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="radar-card-schedule tabular-nums">
                                  {match.displayDate} · {match.displayTime}
                                </div>
                              )}

                              <p className="radar-card-situation">
                                {getCardShortSituation(match, analysis)}
                              </p>

                              <p className="radar-card-explanation">
                                {getCardShortExplanation(match, analysis)}
                              </p>
                            </div>

                            <div className="radar-card-gauge-slot">
                              <RadarScoreGauge
                                score={analysis.excitementScore}
                                tensionLevel={analysis.tension.level}
                                categoryLabel={
                                  INDEX_KIND_LABELS[analysis.indexKind]
                                }
                                scoreLabel={analysis.scoreLabel}
                                size="md"
                                isLive={match.status === 'live'}
                              />
                            </div>
                          </div>
                        </button>
                      </div>

                      <div className="radar-cinema-card-footer">
                        <div className="radar-issue-badges">
                          <span className="radar-issue-pill">
                            Simulated ·{' '}
                            {RADAR_DATASET_LABELS[analysis.dataBasis.datasetSource]}
                          </span>
                          {analysis.dataBasis.hasSummaryScorecardConflict && (
                            <span className="radar-issue-pill conflict">
                              Summary vs. Scorecard Conflict
                            </span>
                          )}
                          {analysis.dataBasis
                            .hasInternalArithmeticInconsistency && (
                            <span className="radar-issue-pill arithmetic">
                              Arithmetic Inconsistency
                            </span>
                          )}
                        </div>

                        <div className="radar-footer-actions">
                          <button
                            type="button"
                            className="radar-details-btn"
                            aria-expanded={isExpanded}
                            aria-controls={`radar-details-${match.id}`}
                            onClick={() => toggleDetails(match.id)}
                          >
                            <span>{isExpanded ? 'Hide Details' : 'Details'}</span>
                            {isExpanded ? (
                              <ChevronUp size={14} />
                            ) : (
                              <ChevronDown size={14} />
                            )}
                          </button>
                          <button
                            type="button"
                            className="radar-open-mc-btn"
                            onClick={() => onSelectMatch(match)}
                          >
                            <span>Match Centre</span>
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <RadarExpandableDetails
                          matchId={match.id}
                          analysis={analysis}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

export function MatchRewindView({
  matches,
  centreDataById,
  teamsById,
  onSelectMatch,
}: RadarAndRewindViewProps) {
  return (
    <MatchRewindPage
      matches={matches}
      centreDataById={centreDataById}
      teamsById={teamsById}
      onSelectMatch={onSelectMatch}
    />
  );
}

export interface AiAssistantViewProps {
  matches: Match[];
  centreDataById: Record<string, MatchCentreData>;
  teamsById: Record<string, Team>;
  selectedMatchId: string;
  onSelectMatchId: (matchId: string) => void;
}

interface AssistantAnswerState extends AskMatchAiResponse {
  question: string;
}

const STATUS_LABELS: Record<Match['status'], string> = {
  live: 'Live',
  upcoming: 'Upcoming',
  completed: 'Completed',
};

const DATASET_SOURCE_LABELS: Record<string, string> = {
  'authored-sample': 'Detailed Authored Sample',
  'synthetic-summary': 'Summary-Derived Sample',
  'match-summary-only': 'Match Summary Only (No Centre Data)',
};

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

function getSafeAssistantErrorMessage(error: unknown): string {
  if (error instanceof AiApiError) {
    return error.message;
  }

  return 'Unable to get a response from MATCHMATE AI right now. Please try again.';
}

function buildSuggestedPrompts(
  match: Match | null,
  matchContext: MatchContext | null,
  homeLabel: string,
  awayLabel: string,
  mode: ExplanationMode,
): string[] {
  if (!match || !matchContext) return [];

  if (match.status === 'live') {
    const prompts: string[] = [];

    if (matchContext.chase.target !== null) {
      prompts.push(
        mode === 'simple'
          ? `Explain the chase equation simply: what do ${homeLabel} vs ${awayLabel} need right now?`
          : `Analyze the chase equation, required run rate (${matchContext.chase.requiredRunRate ?? 'N/A'}), and bowling matchup pressure.`,
      );
    } else {
      prompts.push(
        mode === 'simple'
          ? `Who has the upper hand right now in ${homeLabel} vs ${awayLabel}, and why?`
          : `Assess session control, run rates, and wicket impact in ${homeLabel} vs ${awayLabel}.`,
      );
    }

    prompts.push(
      mode === 'simple'
        ? `Who has been the best batter and best bowler so far in this match?`
        : `Compare the top batters' strike rates and bowlers' economies against the innings run rate.`,
    );

    if (matchContext.commentary.availability === 'partial-sample') {
      prompts.push(
        `What do the available sample commentary overs reveal about momentum?`,
      );
    } else {
      prompts.push(
        `What are the key partnerships or wicket breakthroughs shaping this innings?`,
      );
    }

    return prompts;
  }

  if (match.status === 'upcoming') {
    return [
      `What is currently confirmed vs missing for ${homeLabel} vs ${awayLabel} before the match starts?`,
      `What should viewers watch out for in this ${match.format} fixture at ${match.venue}?`,
      mode === 'simple'
        ? `Explain how ${match.format} format conditions at ${match.venue} affect the game.`
        : `Outline tactical factors for ${match.format} conditions at ${match.venue}, ${match.city}.`,
    ];
  }

  return [
    `Why did ${homeLabel} vs ${awayLabel} finish with "${match.statusText}"?`,
    mode === 'simple'
      ? `Which performances made the biggest difference in this match, explained simply?`
      : `Break down the decisive strike rates, bowling spells, and partnerships in this result.`,
    `What data limitations or discrepancies exist in this match's supplied scorecard?`,
  ];
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${tokenIndex++}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      parts.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export function FormattedAiAnswer({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = renderInlineMarkdown(headingMatch[2], `h-${i}`);
      blocks.push(
        level <= 2 ? (
          <h3 key={`h-${i}`}>{headingText}</h3>
        ) : (
          <h4 key={`h-${i}`}>{headingText}</h4>
        ),
      );
      i += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${start}`}>
          {items.map((item, idx) => (
            <li key={`ul-${start}-${idx}`}>
              {renderInlineMarkdown(item, `ul-${start}-${idx}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${start}`}>
          {items.map((item, idx) => (
            <li key={`ol-${start}-${idx}`}>
              {renderInlineMarkdown(item, `ol-${start}-${idx}`)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      const start = i;
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote key={`bq-${start}`}>
          {renderInlineMarkdown(quoteLines.join(' '), `bq-${start}`)}
        </blockquote>,
      );
      continue;
    }

    const paragraphLines: string[] = [];
    const start = i;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>')
    ) {
      paragraphLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${start}`}>
        {renderInlineMarkdown(paragraphLines.join(' '), `p-${start}`)}
      </p>,
    );
  }

  return <div className="ai-markdown">{blocks}</div>;
}

export function AiAssistantView({
  matches,
  centreDataById,
  teamsById,
  selectedMatchId,
  onSelectMatchId,
}: AiAssistantViewProps) {
  const [explanationMode, setExplanationMode] = useState<ExplanationMode>('simple');
  const [questionInput, setQuestionInput] = useState('');
  const [lastSubmittedQuestion, setLastSubmittedQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answerState, setAnswerState] = useState<AssistantAnswerState | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const activeMatch = useMemo(
    () => matches.find((match) => match.id === selectedMatchId) ?? matches[0] ?? null,
    [matches, selectedMatchId],
  );

  const activeMatchId = activeMatch?.id ?? '';
  const activeMatchIdRef = useRef(activeMatchId);
  activeMatchIdRef.current = activeMatchId;

  const activeCentreData = activeMatch ? centreDataById[activeMatch.id] : undefined;

  const matchContext = useMemo<MatchContext | null>(() => {
    if (!activeMatch) return null;
    return buildMatchContext(activeMatch, activeCentreData, teamsById, {
      explanationMode,
    });
  }, [activeMatch, activeCentreData, teamsById, explanationMode]);

  useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    requestSeqRef.current += 1;
    setIsLoading(false);
    setError(null);
    setAnswerState((prev) =>
      prev && prev.matchId === activeMatchId ? prev : null,
    );
  }, [activeMatchId]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const homeTeam = activeMatch ? teamsById[activeMatch.homeTeamId] : undefined;
  const awayTeam = activeMatch ? teamsById[activeMatch.awayTeamId] : undefined;
  const homeShort = homeTeam?.shortName ?? activeMatch?.homeTeamId.toUpperCase() ?? 'HOME';
  const awayShort = awayTeam?.shortName ?? activeMatch?.awayTeamId.toUpperCase() ?? 'AWAY';

  const suggestedPrompts = useMemo(
    () => buildSuggestedPrompts(activeMatch, matchContext, homeShort, awayShort, explanationMode),
    [activeMatch, matchContext, homeShort, awayShort, explanationMode],
  );

  const dataWarnings = useMemo(() => {
    if (!matchContext) return [];
    const warnings: string[] = [];

    if (matchContext.dataQuality.isSimulatedData) {
      warnings.push(
        `Simulated dataset (${DATASET_SOURCE_LABELS[matchContext.dataQuality.datasetSource] ?? matchContext.dataQuality.datasetSource}): figures represent curated/simulated match data, not live real-world broadcast telemetry.`,
      );
    }

    if (matchContext.commentary.note) {
      warnings.push(matchContext.commentary.note);
    }

    if (matchContext.dataQuality.shotMapStatus === 'simulated-reconciled') {
      warnings.push(
        matchContext.dataQuality.shotMapNote ||
          'Shot Map trajectories are simulated visualizations, not verified historical ball-tracking data.',
      );
    }

    if (matchContext.dataQuality.hasSummaryScorecardConflict) {
      for (const discrepancy of matchContext.dataQuality.discrepancies) {
        warnings.push(`Data conflict: ${discrepancy}`);
      }
    } else if (matchContext.dataQuality.discrepancies.length > 0) {
      for (const discrepancy of matchContext.dataQuality.discrepancies) {
        warnings.push(discrepancy);
      }
    }

    return warnings;
  }, [matchContext]);

  const submitQuestion = async (rawQuestion: string) => {
    if (isLoading || !matchContext || !activeMatch) return;

    const trimmedQuestion = rawQuestion.trim();
    if (!trimmedQuestion) {
      setError('Please enter a question about the selected match.');
      return;
    }

    const targetMatchId = activeMatch.id;
    const targetMode = explanationMode;
    const requestId = ++requestSeqRef.current;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setQuestionInput(rawQuestion);
    setLastSubmittedQuestion(trimmedQuestion);
    setError(null);
    setIsLoading(true);

    try {
      const result = await askMatchAi(
        {
          question: trimmedQuestion,
          matchContext,
          mode: targetMode,
        },
        controller.signal,
      );

      if (
        controller.signal.aborted ||
        requestId !== requestSeqRef.current ||
        activeMatchIdRef.current !== targetMatchId ||
        result.matchId !== targetMatchId
      ) {
        return;
      }

      setAnswerState({
        ...result,
        question: trimmedQuestion,
      });
    } catch (err) {
      if (
        isAbortError(err) ||
        controller.signal.aborted ||
        requestId !== requestSeqRef.current ||
        activeMatchIdRef.current !== targetMatchId
      ) {
        return;
      }

      setError(getSafeAssistantErrorMessage(err));
    } finally {
      if (requestId === requestSeqRef.current) {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitQuestion(questionInput);
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!isLoading && questionInput.trim().length > 0) {
        void submitQuestion(questionInput);
      }
    }
  };

  const handlePromptClick = (promptText: string) => {
    if (isLoading) return;
    setQuestionInput(promptText);
    void submitQuestion(promptText);
  };

  const handleRetry = () => {
    if (isLoading) return;
    const questionToRetry = lastSubmittedQuestion || questionInput;
    if (questionToRetry.trim()) {
      void submitQuestion(questionToRetry);
    }
  };

  const visibleAnswer =
    answerState && activeMatch && answerState.matchId === activeMatch.id
      ? answerState
      : null;

  return (
    <>
      <div className="view-hero-card">
        <div>
          <h1 className="view-hero-title">MATCHMATE AI Assistant</h1>
          <p className="view-hero-desc">
            Ask grounded cricket questions using the active fixture&apos;s scorecard, chase equation, partnerships, and sample commentary.
          </p>
        </div>
        <span className="phase-badge">
          <Sparkles size={14} />
          Gemini Match-Aware AI
        </span>
      </div>

      <div className="assistant-shell">
        <div className="ai-controls-row">
          <div className="ai-match-select-group">
            <label
              htmlFor="assistant-match-select"
              className="modal-meta-label"
            >
              Selected Match Context ({matches.length} Fixtures)
            </label>
            <select
              id="assistant-match-select"
              className="mc-select"
              style={{ width: '100%', height: 38 }}
              value={activeMatch?.id ?? ''}
              onChange={(event) => onSelectMatchId(event.target.value)}
            >
              {matches.map((match) => {
                const home = teamsById[match.homeTeamId];
                const away = teamsById[match.awayTeamId];
                const homeLabel = home?.shortName ?? match.homeTeamId.toUpperCase();
                const awayLabel = away?.shortName ?? match.awayTeamId.toUpperCase();
                return (
                  <option key={match.id} value={match.id}>
                    {homeLabel} vs {awayLabel} · {match.format} · {STATUS_LABELS[match.status]} — {match.series}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="ai-mode-group">
            <span className="modal-meta-label">Explanation Mode</span>
            <div className="filter-pills" role="group" aria-label="Explanation mode">
              {(['simple', 'advanced'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`filter-pill ${explanationMode === mode ? 'active' : ''}`}
                  onClick={() => setExplanationMode(mode)}
                >
                  {mode === 'simple' ? 'Simple' : 'Advanced'}
                </button>
              ))}
            </div>
            <span className="ai-mode-hint">
              {explanationMode === 'simple'
                ? 'Beginner-friendly terms & clear examples'
                : 'Technical run rates, economies & tactical breakdowns'}
            </span>
          </div>
        </div>

        {activeMatch && matchContext && (
          <div className="assistant-response-box" data-match-id={matchContext.matchId}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div>
                <div className="match-series">{activeMatch.series}</div>
                <h2
                  className="team-name"
                  style={{ fontSize: 17, marginTop: 3 }}
                >
                  {homeTeam?.name ?? matchContext.teams.home.name} vs{' '}
                  {awayTeam?.name ?? matchContext.teams.away.name}
                </h2>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="status-pill">{activeMatch.format}</span>
                {activeMatch.status === 'live' ? (
                  <span className="live-badge">
                    <span className="live-dot" />
                    Live
                  </span>
                ) : (
                  <span className={`status-pill ${activeMatch.status}`}>
                    {STATUS_LABELS[activeMatch.status]}
                  </span>
                )}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 14,
                fontSize: 13,
                color: 'var(--text-secondary)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <MapPin size={14} />
                {activeMatch.venue}, {activeMatch.city}
              </span>
              <span>{activeMatch.displayDate} · {activeMatch.displayTime}</span>
            </div>

            <p style={{ fontSize: 13.5, color: 'var(--text-primary)', margin: 0 }}>
              {activeMatch.statusText}
            </p>

            {matchContext.matchSummaryInnings.length > 0 && (
              <div
                className="tabular-nums"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  fontSize: 13,
                  color: 'var(--accent-cyan)',
                }}
              >
                {matchContext.matchSummaryInnings.map((inn, idx) => {
                  const battingTeam = teamsById[inn.teamId];
                  return (
                    <span key={`${inn.teamId}-${idx}`}>
                      {battingTeam?.shortName ?? inn.teamId.toUpperCase()}: {inn.runs}/{inn.wickets} ({inn.overs} ov, RR {inn.runRate})
                    </span>
                  );
                })}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 12,
                paddingTop: 6,
                borderTop: '1px solid var(--border-subtle)',
                fontSize: 12,
                color: 'var(--text-muted)',
              }}
            >
              <span>
                Innings in context: {matchContext.innings.length}
                {matchContext.currentInningsLabel
                  ? ` (${matchContext.currentInningsLabel})`
                  : ''}
              </span>
              <span>
                Source:{' '}
                {DATASET_SOURCE_LABELS[matchContext.dataQuality.datasetSource] ??
                  matchContext.dataQuality.datasetSource}{' '}
                (Simulated)
              </span>
              <span>Mode: {explanationMode === 'simple' ? 'Simple' : 'Advanced'}</span>
            </div>
          </div>
        )}

        {dataWarnings.length > 0 && (
          <div className="ai-warning-banner" role="note" aria-label="Match data quality notices">
            <div className="ai-warning-title">
              <AlertTriangle size={14} />
              <span>Data Transparency &amp; Grounding Notice</span>
            </div>
            <ul className="ai-warning-list">
              {dataWarnings.map((warning, idx) => (
                <li key={`warn-${idx}`}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <div className="modal-meta-label" style={{ marginBottom: 10 }}>
            Suggested questions for {homeShort} vs {awayShort}
          </div>
          <div className="assistant-prompts">
            {suggestedPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className={`assistant-prompt-chip ${
                  lastSubmittedQuestion === prompt ? 'active' : ''
                }`}
                disabled={isLoading || !matchContext}
                onClick={() => handlePromptClick(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <form className="ai-composer" onSubmit={handleFormSubmit}>
          <label htmlFor="ai-question-input" className="modal-meta-label">
            Ask a question about {homeShort} vs {awayShort}
          </label>
          <textarea
            id="ai-question-input"
            className="ai-textarea"
            rows={3}
            value={questionInput}
            onChange={(event) => {
              setQuestionInput(event.target.value);
              if (error && event.target.value.trim()) {
                setError(null);
              }
            }}
            onKeyDown={handleTextareaKeyDown}
            placeholder={`Ask MATCHMATE about ${homeShort} vs ${awayShort} — win situation, key batters, bowling spells, or partnerships...`}
            aria-label="Ask MATCHMATE a question about the selected match"
          />
          <div className="ai-composer-footer">
            <span className="ai-composer-hint">
              Press Enter to send · Shift+Enter for new line
            </span>
            <button
              type="submit"
              className="btn-primary ai-submit-btn"
              disabled={isLoading || !questionInput.trim() || !matchContext}
            >
              {isLoading ? (
                <>
                  <Loader2 size={15} className="ai-spin" />
                  <span>Analyzing…</span>
                </>
              ) : (
                <>
                  <Send size={15} />
                  <span>Ask MATCHMATE</span>
                </>
              )}
            </button>
          </div>
        </form>

        {isLoading && (
          <div className="ai-loading-banner" role="status" aria-live="polite">
            <span className="ai-loading-left">
              <Loader2 size={15} className="ai-spin" />
              <span>
                Analyzing {homeShort} vs {awayShort} in{' '}
                {explanationMode === 'simple' ? 'Simple' : 'Advanced'} mode…
              </span>
            </span>
            <button
              type="button"
              className="btn-secondary"
              style={{ height: 28, padding: '0 10px', fontSize: 12 }}
              onClick={() => {
                abortControllerRef.current?.abort();
                abortControllerRef.current = null;
                requestSeqRef.current += 1;
                setIsLoading(false);
              }}
            >
              Cancel
            </button>
          </div>
        )}

        {error && (
          <div className="ai-error-box" role="alert">
            <div className="ai-error-main">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
            {(lastSubmittedQuestion || questionInput.trim()) && (
              <button
                type="button"
                className="btn-secondary"
                style={{ height: 30, padding: '0 11px', fontSize: 12.5 }}
                disabled={isLoading}
                onClick={handleRetry}
              >
                <RefreshCw size={13} />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {visibleAnswer ? (
          <div className={`ai-answer-card ${isLoading ? 'updating' : ''}`}>
            <div className="ai-answer-header">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: 'var(--accent-cyan)',
                }}
              >
                <Sparkles size={15} />
                <span>MATCHMATE AI Response</span>
              </div>
              <div className="ai-answer-meta">
                <span className="ai-meta-chip accent">
                  {visibleAnswer.mode === 'simple' ? 'Simple Mode' : 'Advanced Mode'}
                </span>
                <span className="ai-meta-chip">
                  Source:{' '}
                  {DATASET_SOURCE_LABELS[visibleAnswer.dataSource] ??
                    visibleAnswer.dataSource}
                </span>
              </div>
            </div>

            <div className="ai-question-echo">
              <strong>Asked:</strong> {visibleAnswer.question}
            </div>

            <FormattedAiAnswer content={visibleAnswer.answer} />
          </div>
        ) : (
          !isLoading &&
          !error && (
            <div className="assistant-response-box">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--accent-cyan)',
                }}
              >
                <Sparkles size={15} />
                <span>Ready for {homeShort} vs {awayShort}</span>
              </div>
              <p
                style={{
                  fontSize: 13.5,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.55,
                  margin: 0,
                }}
              >
                Choose a suggested prompt above or write your own question to get a grounded Gemini breakdown tailored to {explanationMode === 'simple' ? 'beginner-friendly language' : 'advanced tactical analysis'}.
              </p>
            </div>
          )
        )}
      </div>
    </>
  );
}
