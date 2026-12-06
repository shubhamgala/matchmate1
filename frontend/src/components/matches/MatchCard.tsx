import type { CSSProperties } from 'react';
import { ArrowRight, Calendar, Clock, MapPin, Zap } from 'lucide-react';
import type { Match, Team } from '../../types/cricket';
import type { WorthItMatchAnalysis } from '../../services/worthItRadar';
import { TeamLogo } from '../common/TeamLogo';

interface MatchCardProps {
  match: Match;
  teamsById: Record<string, Team>;
  followedTeamIds: string[];
  radarAnalysis?: WorthItMatchAnalysis;
  onSelectMatch: (match: Match) => void;
}

export function MatchCard({
  match,
  teamsById,
  followedTeamIds,
  radarAnalysis,
  onSelectMatch,
}: MatchCardProps) {
  const homeTeam = teamsById[match.homeTeamId];
  const awayTeam = teamsById[match.awayTeamId];

  if (!homeTeam || !awayTeam) {
    return null;
  }

  const getInningsForTeam = (teamId: string) =>
    match.innings.find((inning) => inning.teamId === teamId);

  const orderedTeams: Team[] =
    match.innings.length === 2
      ? [
          teamsById[match.innings[0].teamId] ?? homeTeam,
          teamsById[match.innings[1].teamId] ?? awayTeam,
        ]
      : [homeTeam, awayTeam];

  const cardStyle = {
    '--home-color': homeTeam.primaryColor,
    '--away-color': awayTeam.secondaryColor,
  } as CSSProperties;

  const ctaLabel =
    match.status === 'live'
      ? 'Open Scorecard'
      : match.status === 'upcoming'
        ? 'Match Preview'
        : 'View Rewind';

  return (
    <button
      type="button"
      className={`match-card ${match.status}`}
      style={cardStyle}
      onClick={() => onSelectMatch(match)}
    >
      <div className="match-card-header">
        <span className="match-series">{match.series}</span>
        <div className="match-badges">
          <span className={`format-badge ${match.format}`}>{match.format}</span>
          {match.status === 'live' && (
            <span className="live-badge">
              <span className="live-dot" aria-hidden="true" />
              In Play
            </span>
          )}
          {match.status === 'upcoming' && (
            <span className="status-pill upcoming">Upcoming</span>
          )}
          {match.status === 'completed' && (
            <span className="status-pill completed">Result</span>
          )}
        </div>
      </div>

      <div className="match-teams">
        {orderedTeams.map((team) => {
          const inning = getInningsForTeam(team.id);
          const isFollowed = followedTeamIds.includes(team.id);

          return (
            <div
              key={team.id}
              className={`match-team-row ${inning?.isBatting ? 'batting-active' : ''}`}
            >
              <div className="match-team-left">
                <TeamLogo
                  team={team}
                  size={match.status === 'live' ? 'lg' : 'md'}
                />
                <div className="match-team-meta">
                  <span className="match-team-name">
                    <span>{team.name}</span>
                    {isFollowed && (
                      <span
                        className="followed-dot"
                        title="Following this team"
                        aria-label="Following"
                      />
                    )}
                  </span>
                  <span className="match-team-code">
                    <span>{team.shortName}</span>
                    {inning?.isBatting && (
                      <span className="batting-indicator">At Crease</span>
                    )}
                  </span>
                </div>
              </div>

              {inning ? (
                <div className="match-score-right tabular-nums">
                  <span className="score-main">
                    {inning.runs}/{inning.wickets}
                  </span>
                  <span className="score-sub-row">
                    <span className="score-overs">{inning.overs} ov</span>
                    {inning.runRate && (
                      <span className="score-crr">CRR {inning.runRate}</span>
                    )}
                  </span>
                </div>
              ) : (
                <span className="score-overs tabular-nums">Fixture</span>
              )}
            </div>
          );
        })}
      </div>

      {match.status === 'upcoming' ? (
        <div className="cricket-equation-strip upcoming tabular-nums">
          <span className="upcoming-schedule-item">
            <Calendar size={13} color="#f59e0b" />
            <span>{match.displayDate}</span>
          </span>
          <span className="upcoming-schedule-item">
            <Clock size={13} color="#38bdf8" />
            <span>{match.displayTime}</span>
          </span>
        </div>
      ) : (
        <div className="cricket-equation-strip">
          <p className="match-status-text">{match.statusText}</p>
          {match.target && match.requiredRunRate && (
            <span className="chase-chip tabular-nums">
              Target {match.target} · RRR {match.requiredRunRate}
            </span>
          )}
        </div>
      )}

      <div className="match-card-footer">
        <span className="match-venue">
          <MapPin size={13} />
          <span>
            {match.venue}, {match.city}
          </span>
        </span>
        <div className="match-footer-right">
          {(() => {
            const score = radarAnalysis ? radarAnalysis.excitementScore : match.worthItScore;
            const kind = radarAnalysis?.indexKind;
            const chipClass =
              kind === 'pre-match-anticipation'
                ? 'worth-it-chip pre-match tabular-nums'
                : kind === 'completed-replay'
                  ? 'worth-it-chip replay tabular-nums'
                  : 'worth-it-chip tabular-nums';
            const chipText =
              kind === 'live-excitement'
                ? `Live ${score}`
                : kind === 'pre-match-anticipation'
                  ? `Preview ${score}`
                  : kind === 'completed-replay'
                    ? `Replay ${score}`
                    : `${score}`;
            const chipTitle =
              kind === 'live-excitement'
                ? `Live Excitement Index: ${score}/100 (${radarAnalysis?.scoreLabel})`
                : kind === 'pre-match-anticipation'
                  ? `Pre-Match Anticipation Index (not live tension): ${score}/100`
                  : kind === 'completed-replay'
                    ? `Completed Replay Index: ${score}/100 (${radarAnalysis?.scoreLabel})`
                    : 'Worth-It Excitement Index';

            return (
              <span className={chipClass} title={chipTitle}>
                <Zap size={12} />
                <span>{chipText}</span>
              </span>
            );
          })()}
          <span className="card-cta">
            <span>{ctaLabel}</span>
            <ArrowRight size={12} />
          </span>
        </div>
      </div>
    </button>
  );
}
