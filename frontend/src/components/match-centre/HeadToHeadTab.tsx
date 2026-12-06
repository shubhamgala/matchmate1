import { ShieldAlert } from 'lucide-react';
import type { Match, MatchCentreData, Team } from '../../types/cricket';
import { TeamLogo } from '../common/TeamLogo';

interface HeadToHeadTabProps {
  match: Match;
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
}

export function HeadToHeadTab({
  match,
  centreData,
  teamsById,
}: HeadToHeadTabProps) {
  const home = teamsById[match.homeTeamId];
  const away = teamsById[match.awayTeamId];
  const h2h = centreData.headToHead;

  if (!home || !away) return null;

  const total = Math.max(1, h2h.totalSampleMeetings);
  const homePct = Math.round((h2h.homeTeamWins / total) * 100);
  const drawPct = Math.round((h2h.drawsOrTies / total) * 100);
  const awayPct = Math.max(0, 100 - homePct - drawPct);

  return (
    <div className="mc-tab-stack">
      <div className="mc-panel">
        <div className="mc-panel-head">
          <div>
            <h3 className="mc-panel-title">Team Head-to-Head Summary</h3>
            <p className="mc-panel-sub">{h2h.sampleWindowLabel}</p>
          </div>
          <span className="mc-sim-pill">
            <ShieldAlert size={12} />
            <span>Simulated Sample Data</span>
          </span>
        </div>

        <div className="mc-h2h-banner">
          <div className="mc-h2h-side">
            <TeamLogo team={home} size="md" />
            <div>
              <div className="mc-h2h-count tabular-nums">{h2h.homeTeamWins}</div>
              <div className="mc-panel-sub">{home.name} Wins</div>
            </div>
          </div>

          <div className="mc-h2h-center">
            <div className="mc-h2h-count tabular-nums">{h2h.drawsOrTies}</div>
            <div className="mc-panel-sub">Draw / Tie / NR</div>
          </div>

          <div className="mc-h2h-side right">
            <div style={{ textAlign: 'right' }}>
              <div className="mc-h2h-count tabular-nums">{h2h.awayTeamWins}</div>
              <div className="mc-panel-sub">{away.name} Wins</div>
            </div>
            <TeamLogo team={away} size="md" />
          </div>
        </div>

        <div className="mc-h2h-bar" aria-label="Simulated win split bar">
          <div
            style={{ width: `${homePct}%`, background: home.primaryColor }}
            title={`${home.name}: ${homePct}%`}
          />
          <div
            style={{ width: `${drawPct}%`, background: '#64748b' }}
            title={`Draw/Tie: ${drawPct}%`}
          />
          <div
            style={{ width: `${awayPct}%`, background: away.secondaryColor }}
            title={`${away.name}: ${awayPct}%`}
          />
        </div>
      </div>

      <div className="mc-stats-grid">
        <div className="mc-panel">
          <h3 className="mc-panel-title">Recent Sample Meetings</h3>
          <div className="mc-zone-list">
            {h2h.recentMeetings.map((item) => (
              <div key={item.label} className="mc-recent-over-box">
                <div className="mc-recent-over-top">
                  <strong>{item.label}</strong>
                  <span className="mc-panel-sub">{item.venue}</span>
                </div>
                <p className="mc-body-text" style={{ marginTop: 4 }}>
                  {item.result}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="mc-panel">
          <h3 className="mc-panel-title">Player Matchup Ledger</h3>
          <p className="mc-panel-sub">
            Key batter vs bowler battles from simulated sample data
          </p>
          <div className="mc-table-scroll">
            <table className="mc-table">
              <thead>
                <tr>
                  <th>Batter</th>
                  <th>Bowler</th>
                  <th className="num">B</th>
                  <th className="num">R</th>
                  <th className="num">4s/6s</th>
                  <th className="num">Out</th>
                  <th className="num">SR</th>
                </tr>
              </thead>
              <tbody>
                {h2h.playerMatchups.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.batter}</strong>
                    </td>
                    <td>{row.bowler}</td>
                    <td className="num tabular-nums">{row.balls}</td>
                    <td className="num tabular-nums">{row.runs}</td>
                    <td className="num tabular-nums">
                      {row.fours}/{row.sixes}
                    </td>
                    <td className="num tabular-nums">{row.dismissals}</td>
                    <td className="num tabular-nums">{row.strikeRate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
