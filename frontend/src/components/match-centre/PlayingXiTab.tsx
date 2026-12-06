import type { Match, MatchCentreData, Team } from '../../types/cricket';
import { TeamLogo } from '../common/TeamLogo';

interface PlayingXiTabProps {
  match: Match;
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
}

export function PlayingXiTab({
  match,
  centreData,
  teamsById,
}: PlayingXiTabProps) {
  const teamIds = [match.homeTeamId, match.awayTeamId];

  return (
    <div className="mc-xi-grid">
      {teamIds.map((teamId) => {
        const team = teamsById[teamId];
        const players = centreData.playingXI[teamId] ?? [];
        if (!team) return null;

        return (
          <section key={team.id} className="mc-panel">
            <div className="mc-panel-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <TeamLogo team={team} size="md" />
                <div>
                  <h3 className="mc-panel-title">{team.name} — Playing XI</h3>
                  <p className="mc-panel-sub">
                    {match.status === 'upcoming'
                      ? 'Probable simulated lineup (batting order)'
                      : 'Confirmed simulated XI (matches scorecard order)'}
                  </p>
                </div>
              </div>
              <span className="section-count tabular-nums">{players.length}</span>
            </div>

            <div className="mc-xi-list">
              {players.map((player) => (
                <div key={player.id} className="mc-xi-row">
                  <span className="mc-xi-num tabular-nums">
                    #{player.battingPosition}
                  </span>
                  <div className="mc-xi-info">
                    <div className="mc-player-cell">
                      <strong>{player.name}</strong>
                      {player.tag && (
                        <span className="mc-role-tag">{player.tag}</span>
                      )}
                      <span className="mc-hand-pill">{player.battingHand}</span>
                    </div>
                    <span className="mc-panel-sub">{player.style}</span>
                  </div>
                  <span className="mc-xi-role">{player.role}</span>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
