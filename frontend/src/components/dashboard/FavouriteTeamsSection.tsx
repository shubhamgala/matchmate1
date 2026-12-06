import type { CSSProperties } from 'react';
import { Calendar, Check, Heart, Plus } from 'lucide-react';
import type { Match, Team } from '../../types/cricket';
import { TeamLogo } from '../common/TeamLogo';

interface FavouriteTeamsSectionProps {
  teams: Team[];
  matches?: Match[];
  teamsById?: Record<string, Team>;
  followedTeamIds: string[];
  onToggleFollow: (teamId: string) => void;
  title?: string;
  subtitle?: string;
}

export function FavouriteTeamsSection({
  teams,
  matches = [],
  teamsById = {},
  followedTeamIds,
  onToggleFollow,
  title = 'Favourite Teams',
  subtitle = 'Follow squads to personalize your live slate and upcoming fixtures',
}: FavouriteTeamsSectionProps) {
  return (
    <section className="section-block" aria-labelledby="fav-teams-heading">
      <div className="section-header">
        <div className="section-title-group">
          <span className="section-icon-wrap">
            <Heart size={16} />
          </span>
          <h2 id="fav-teams-heading" className="section-title">
            {title}
          </h2>
          <span className="section-count tabular-nums">
            {followedTeamIds.length} following
          </span>
        </div>
        <p className="section-subtitle">{subtitle}</p>
      </div>

      <div className="teams-grid">
        {teams.map((team) => {
          const isFollowed = followedTeamIds.includes(team.id);
          const nextUpcoming = matches.find(
            (m) =>
              m.status === 'upcoming' &&
              (m.homeTeamId === team.id || m.awayTeamId === team.id),
          );
          const opponentId = nextUpcoming
            ? nextUpcoming.homeTeamId === team.id
              ? nextUpcoming.awayTeamId
              : nextUpcoming.homeTeamId
            : null;
          const opponent = opponentId ? teamsById[opponentId] : undefined;

          const cardStyle = {
            '--team-accent': team.primaryColor,
          } as CSSProperties;

          return (
            <article
              key={team.id}
              className={`team-card ${isFollowed ? 'followed' : ''}`}
              style={cardStyle}
            >
              <div className="team-card-top">
                <div className="team-identity">
                  <TeamLogo team={team} size="md" />
                  <div style={{ minWidth: 0 }}>
                    <h3 className="team-name">{team.name}</h3>
                    <p className="team-rank">{team.iccRankLabel}</p>
                  </div>
                </div>
              </div>

              <div className="team-upcoming-row">
                <Calendar size={12} aria-hidden="true" />
                {nextUpcoming ? (
                  <span className="tabular-nums">
                    Next: vs {opponent?.shortName ?? opponentId?.toUpperCase()} ·{' '}
                    {nextUpcoming.format} · {nextUpcoming.displayDate}
                  </span>
                ) : (
                  <span>No upcoming fixture in current slate</span>
                )}
              </div>

              <div className="team-card-bottom">
                <div className="form-pills" aria-label="Recent 5 match form">
                  {team.recentForm.map((result, idx) => (
                    <span
                      key={`${team.id}-form-${idx}`}
                      className={`form-pill ${result === 'W' ? 'win' : 'loss'}`}
                      title={result === 'W' ? 'Win' : 'Loss'}
                    >
                      {result}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  className={`follow-btn ${isFollowed ? 'following' : ''}`}
                  onClick={() => onToggleFollow(team.id)}
                  aria-pressed={isFollowed}
                >
                  {isFollowed ? (
                    <>
                      <Check size={13} />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <Plus size={13} />
                      <span>Follow</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
