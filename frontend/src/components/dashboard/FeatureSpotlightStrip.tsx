import { ArrowUpRight, Compass, Radar, RotateCcw, Sparkles, Users } from 'lucide-react';
import type { Match, NavSectionId, Team } from '../../types/cricket';
import type { WorthItMatchAnalysis } from '../../services/worthItRadar';
import { TeamLogo } from '../common/TeamLogo';

interface FeatureSpotlightStripProps {
  topRadarMatch?: Match;
  topRadarAnalysis?: WorthItMatchAnalysis;
  latestCompletedMatch?: Match;
  teamsById: Record<string, Team>;
  followedTeams: Team[];
  onNavigate: (section: NavSectionId) => void;
}

export function FeatureSpotlightStrip({
  topRadarMatch,
  topRadarAnalysis,
  latestCompletedMatch,
  teamsById,
  followedTeams,
  onNavigate,
}: Omit<FeatureSpotlightStripProps, 'onSelectMatch'>) {
  const radarHome = topRadarMatch ? teamsById[topRadarMatch.homeTeamId] : undefined;
  const radarAway = topRadarMatch ? teamsById[topRadarMatch.awayTeamId] : undefined;
  const radarCategoryLabel = topRadarAnalysis
    ? topRadarAnalysis.indexKind === 'live-excitement'
      ? 'Live Excitement'
      : topRadarAnalysis.indexKind === 'pre-match-anticipation'
        ? 'Pre-Match Anticipation'
        : 'Replay Index'
    : 'Drama Index';
  const radarTagText = topRadarAnalysis
    ? `${radarCategoryLabel} · ${topRadarAnalysis.excitementScore}/100`
    : topRadarMatch
      ? `Top Index ${topRadarMatch.worthItScore}/100`
      : 'Drama Index';

  const rewindHome = latestCompletedMatch
    ? teamsById[latestCompletedMatch.homeTeamId]
    : undefined;
  const rewindAway = latestCompletedMatch
    ? teamsById[latestCompletedMatch.awayTeamId]
    : undefined;

  return (
    <section className="section-block" aria-labelledby="feature-discovery-heading">
      <div className="section-header">
        <div className="section-title-group">
          <span className="section-icon-wrap">
            <Compass size={16} />
          </span>
          <h2 id="feature-discovery-heading" className="section-title">
            Intelligence Suite
          </h2>
          <span className="section-count tabular-nums">4</span>
        </div>
        <p className="section-subtitle">
          Jump straight into deterministic Radar, grounded Gemini analysis, squad curation, and match rewind
        </p>
      </div>

      <div className="feature-entry-grid">
        <button
          type="button"
          className="feature-entry-card radar"
          onClick={() => onNavigate('worth-it')}
        >
          <div>
            <div className="feature-entry-top">
              <span className="feature-entry-badge">
                <Radar size={14} />
                Worth-It Radar
              </span>
              <span className="feature-entry-tag tabular-nums">
                {radarTagText}
              </span>
            </div>
            <h3 className="feature-entry-title" style={{ marginTop: 10 }}>
              {radarHome && radarAway
                ? `${radarHome.shortName} vs ${radarAway.shortName} · ${
                    topRadarAnalysis
                      ? `${topRadarAnalysis.scoreLabel} (${topRadarAnalysis.tension.level})`
                      : topRadarMatch?.worthItTag
                  }`
                : 'Spot High-Drama Fixtures'}
            </h3>
            <p className="feature-entry-desc">
              {topRadarAnalysis
                ? topRadarAnalysis.tension.summary
                : 'Compare sample match excitement scores before tuning in so you never miss a tense chase or new-ball spell.'}
            </p>
          </div>
          <div className="feature-entry-footer">
            <span>
              {topRadarAnalysis
                ? `${topRadarAnalysis.momentum.advantageLabel}${topRadarMatch ? ` · ${topRadarMatch.venue}` : ''}`
                : topRadarMatch
                  ? topRadarMatch.venue
                  : 'Ranked active & upcoming slate'}
            </span>
            <span className="feature-entry-cta">
              <span>Open Radar</span>
              <ArrowUpRight size={14} />
            </span>
          </div>
        </button>

        <button
          type="button"
          className="feature-entry-card assistant"
          onClick={() => onNavigate('assistant')}
        >
          <div>
            <div className="feature-entry-top">
              <span className="feature-entry-badge">
                <Sparkles size={14} />
                AI Match Assistant
              </span>
              <span className="feature-entry-tag">Gemini Grounded</span>
            </div>
            <h3 className="feature-entry-title" style={{ marginTop: 10 }}>
              {radarHome && radarAway
                ? `Ask About ${radarHome.shortName} vs ${radarAway.shortName}`
                : 'Match-Aware Q&A'}
            </h3>
            <p className="feature-entry-desc">
              Simple beginner takeaways or advanced tactical breakdowns grounded strictly in scorecard &amp; commentary context.
            </p>
          </div>
          <div className="feature-entry-footer">
            <span>Simple &amp; Advanced Modes</span>
            <span className="feature-entry-cta">
              <span>Ask Assistant</span>
              <ArrowUpRight size={14} />
            </span>
          </div>
        </button>

        <button
          type="button"
          className="feature-entry-card bring-in"
          onClick={() => onNavigate('following')}
        >
          <div>
            <div className="feature-entry-top">
              <span className="feature-entry-badge">
                <Users size={14} />
                Bring-Them-In
              </span>
              <span className="feature-entry-tag tabular-nums">
                {followedTeams.length} Squads Active
              </span>
            </div>
            <h3 className="feature-entry-title" style={{ marginTop: 10 }}>
              Pull Your Squads Into Focus
            </h3>
            <p className="feature-entry-desc">
              Bring your favourite international and T20 teams into a unified slate with instant follow controls and upcoming fixtures.
            </p>
          </div>
          <div className="feature-entry-footer">
            <span className="mini-crest-stack" aria-hidden="true">
              {followedTeams.slice(0, 4).map((team) => (
                <TeamLogo key={team.id} team={team} size="sm" />
              ))}
            </span>
            <span className="feature-entry-cta">
              <span>Curate Feed</span>
              <ArrowUpRight size={14} />
            </span>
          </div>
        </button>

        <button
          type="button"
          className="feature-entry-card rewind"
          onClick={() => onNavigate('rewind')}
        >
          <div>
            <div className="feature-entry-top">
              <span className="feature-entry-badge">
                <RotateCcw size={14} />
                AI Match Rewind
              </span>
              <span className="feature-entry-tag">AI Story Engine</span>
            </div>
            <h3 className="feature-entry-title" style={{ marginTop: 10 }}>
              {rewindHome && rewindAway
                ? `Revisit ${rewindHome.shortName} vs ${rewindAway.shortName}`
                : 'Turning-Point Replay Vault'}
            </h3>
            <p className="feature-entry-desc">
              Deterministic phase timelines, turning-point analysis, and grounded Gemini storytelling across completed fixtures.
            </p>
          </div>
          <div className="feature-entry-footer">
            <span>
              {latestCompletedMatch
                ? latestCompletedMatch.worthItTag
                : 'Completed match classics'}
            </span>
            <span className="feature-entry-cta">
              <span>Open Rewind</span>
              <ArrowUpRight size={14} />
            </span>
          </div>
        </button>
      </div>
    </section>
  );
}
