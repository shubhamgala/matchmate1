import { useRef } from 'react';
import { ArrowRight, MapPin, Radio, Sparkles } from 'lucide-react';
import type { Match, NavSectionId, Team } from '../../types/cricket';
import type { WorthItMatchAnalysis } from '../../services/worthItRadar';
import { useViewportVisibilityPause } from '../../hooks/useRadarScrollSystem';
import { TeamLogo } from '../common/TeamLogo';
import {
  getRadarHeatTier,
  RadarScoreGauge,
} from '../radar/RadarScoreGauge';

interface WelcomeBannerProps {
  liveCount: number;
  upcomingCount: number;
  followedCount: number;
  featuredMatch?: Match;
  featuredAnalysis?: WorthItMatchAnalysis;
  teamsById?: Record<string, Team>;
  onNavigate: (section: NavSectionId) => void;
  onSelectMatch?: (match: Match) => void;
}

export function WelcomeBanner({
  liveCount,
  upcomingCount,
  followedCount,
  featuredMatch,
  featuredAnalysis,
  teamsById = {},
  onNavigate,
  onSelectMatch,
}: WelcomeBannerProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const isAmbientPaused = useViewportVisibilityPause(heroRef);

  const featuredHome = featuredMatch
    ? teamsById[featuredMatch.homeTeamId]
    : undefined;
  const featuredAway = featuredMatch
    ? teamsById[featuredMatch.awayTeamId]
    : undefined;
  const homeShort =
    featuredHome?.shortName ?? featuredMatch?.homeTeamId.toUpperCase() ?? 'HOME';
  const awayShort =
    featuredAway?.shortName ?? featuredMatch?.awayTeamId.toUpperCase() ?? 'AWAY';

  const isFeaturedLive = featuredMatch?.status === 'live';
  const heatTier = featuredAnalysis
    ? getRadarHeatTier(featuredAnalysis.excitementScore, Boolean(isFeaturedLive))
    : 'heat-static';
  const categoryLabel = featuredAnalysis
    ? featuredAnalysis.indexKind === 'live-excitement'
      ? 'Live Excitement'
      : featuredAnalysis.indexKind === 'pre-match-anticipation'
        ? 'Pre-Match Anticipation'
        : 'Completed Replay'
    : 'Live Excitement';

  return (
    <section
      ref={heroRef}
      className={`dash-cinema-hero ${heatTier} ${isAmbientPaused ? 'is-paused' : ''}`}
      aria-label="MATCHMATE Broadcast Hero"
    >
      <div className="dash-hero-lights" aria-hidden="true" />
      <div className={`dash-hero-sweep ${heatTier}`} aria-hidden="true" />
      <div className="dash-hero-arc" aria-hidden="true">
        <svg viewBox="0 0 1200 320" preserveAspectRatio="none">
          <ellipse
            cx="600"
            cy="312"
            rx="540"
            ry="185"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeDasharray="6 10"
          />
          <ellipse
            cx="600"
            cy="312"
            rx="300"
            ry="104"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.85"
          />
        </svg>
      </div>

      <div className="dash-hero-topbar">
        <div className="dash-hero-eyebrow-group">
          <span className="welcome-eyebrow">
            <Radio size={12} />
            MATCHDAY BROADCAST HUB
          </span>
          <span className="welcome-sample-pill">
            <Sparkles size={11} />
            Simulated Sample Slate
          </span>
        </div>

        <div className="dash-hero-slate-stats tabular-nums">
          <span className="dash-slate-stat">
            <strong>{liveCount}</strong> In Play
          </span>
          <span className="dash-slate-stat">
            <strong>{followedCount}</strong> Following
          </span>
          <span className="dash-slate-stat">
            <strong>{upcomingCount}</strong> Upcoming
          </span>
          <button
            type="button"
            className="dash-slate-link"
            onClick={() => onNavigate('live')}
          >
            <span>Full Live Center</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {featuredMatch && featuredAnalysis ? (
        <div className="dash-hero-grid">
          <div className="dash-hero-main">
            <div data-dash-stage="headline" className="dash-hero-headline-block">
              <div className="dash-hero-badges">
                {isFeaturedLive ? (
                  <span className="live-badge">
                    <span className="live-dot" aria-hidden="true" />
                    Live Featured Match
                  </span>
                ) : (
                  <span className="status-pill upcoming">
                    Upcoming Featured Match
                  </span>
                )}
                <span className={`format-badge ${featuredMatch.format}`}>
                  {featuredMatch.format}
                </span>
                <span className="dash-hero-series">
                  {featuredMatch.series}
                </span>
              </div>

              <h1 className="dash-hero-title">
                {featuredHome?.name ?? homeShort} vs{' '}
                {featuredAway?.name ?? awayShort}
              </h1>

              <span className="dash-hero-venue">
                <MapPin size={13} />
                {featuredMatch.venue}, {featuredMatch.city}
              </span>
            </div>

            <div data-dash-stage="scoreboard" className="dash-hero-scoreboard-block">
              {featuredMatch.innings.length > 0 ? (
                <div className="dash-hero-scores tabular-nums">
                  {featuredMatch.innings.map((inn, idx) => {
                    const team = teamsById[inn.teamId];
                    return (
                      <div
                        key={`${inn.teamId}-${idx}`}
                        className={`dash-hero-team-score ${
                          inn.isBatting ? 'is-batting' : ''
                        }`}
                      >
                        <div className="dash-hero-team-label">
                          {team && <TeamLogo team={team} size="md" />}
                          <span>{team?.shortName ?? inn.teamId.toUpperCase()}</span>
                        </div>
                        <div className="dash-hero-score-val">
                          <strong>
                            {inn.runs}/{inn.wickets}
                          </strong>
                          <span>
                            ({inn.overs} ov{inn.runRate ? ` · RR ${inn.runRate}` : ''})
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="dash-hero-upcoming-meta tabular-nums">
                  <span>{featuredMatch.displayDate}</span>
                  <span>·</span>
                  <span>{featuredMatch.displayTime}</span>
                </div>
              )}

              <p className="dash-hero-situation">
                {featuredMatch.statusText}
                {featuredMatch.target && featuredMatch.requiredRunRate
                  ? ` · Target ${featuredMatch.target} · RRR ${featuredMatch.requiredRunRate}`
                  : ''}
              </p>
            </div>

            <div data-dash-stage="actions" className="dash-hero-actions-block">
              <p className="dash-hero-insight">
                {featuredAnalysis.tension.summary}
              </p>

              <div className="dash-hero-cta-row">
                {onSelectMatch ? (
                  <button
                    type="button"
                    className="btn-primary dash-hero-cta"
                    onClick={() => onSelectMatch(featuredMatch)}
                  >
                    <span>Open Match Centre</span>
                    <ArrowRight size={15} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-primary dash-hero-cta"
                    onClick={() => onNavigate('worth-it')}
                  >
                    <span>Open Worth-It Radar</span>
                    <ArrowRight size={15} />
                  </button>
                )}

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onNavigate('worth-it')}
                >
                  <span>Full Radar Slate</span>
                </button>
              </div>
            </div>
          </div>

          <div data-dash-stage="gauge" className="dash-hero-gauge-col">
            <RadarScoreGauge
              score={featuredAnalysis.excitementScore}
              tensionLevel={featuredAnalysis.tension.level}
              categoryLabel={categoryLabel}
              scoreLabel={featuredAnalysis.scoreLabel}
              size="lg"
              isLive={Boolean(isFeaturedLive)}
              isPaused={isAmbientPaused}
            />
          </div>
        </div>
      ) : (
        <div className="dash-hero-fallback">
          <h1 className="dash-hero-title">MATCHMATE Command Center</h1>
          <p className="dash-hero-insight">
            Explore active scorecards, follow your squads, and inspect Worth-It Radar excitement metrics.
          </p>
          <button
            type="button"
            className="btn-primary dash-hero-cta"
            onClick={() => onNavigate('live')}
          >
            <span>Open Live Center</span>
            <ArrowRight size={15} />
          </button>
        </div>
      )}
    </section>
  );
}
