import { useState } from 'react';
import type { MatchCentreData, Team } from '../../types/cricket';
import { TeamLogo } from '../common/TeamLogo';

interface ScorecardTabProps {
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
}

export function ScorecardTab({ centreData, teamsById }: ScorecardTabProps) {
  const inningsList = centreData.inningsDetails;
  const defaultInnings =
    inningsList.find((inn) => inn.isBatting) ??
    inningsList[inningsList.length - 1];
  const [selectedInningsId, setSelectedInningsId] = useState<string>(
    defaultInnings?.id ?? '',
  );

  if (inningsList.length === 0) {
    return (
      <div className="empty-state">
        <p>Scorecards will appear once the match begins.</p>
      </div>
    );
  }

  const activeInnings =
    inningsList.find((inn) => inn.id === selectedInningsId) ??
    defaultInnings ??
    inningsList[0];

  const battingTeam = teamsById[activeInnings.battingTeamId];
  const bowlingTeam = teamsById[activeInnings.bowlingTeamId];

  return (
    <div className="mc-tab-stack">
      <div className="mc-innings-switcher" role="tablist" aria-label="Select innings">
        {inningsList.map((inn) => {
          const team = teamsById[inn.battingTeamId];
          const isSelected = inn.id === activeInnings.id;
          return (
            <button
              key={inn.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`mc-innings-pill ${isSelected ? 'active' : ''}`}
              onClick={() => setSelectedInningsId(inn.id)}
            >
              {team && <TeamLogo team={team} size="sm" />}
              <span className="mc-innings-pill-text">
                <span>{inn.label}</span>
                <strong className="tabular-nums">
                  {inn.runs}/{inn.wickets} ({inn.overs} ov)
                </strong>
              </span>
            </button>
          );
        })}
      </div>

      {/* Batting Table */}
      <div className="mc-panel">
        <div className="mc-panel-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {battingTeam && <TeamLogo team={battingTeam} size="sm" />}
            <div>
              <h3 className="mc-panel-title">{activeInnings.label} — Batting</h3>
              <p className="mc-panel-sub tabular-nums">
                Total: {activeInnings.runs}/{activeInnings.wickets} in{' '}
                {activeInnings.overs} overs (RR {activeInnings.runRate})
              </p>
            </div>
          </div>
          {activeInnings.isBatting && (
            <span className="batting-indicator">Innings In Progress</span>
          )}
        </div>

        <div className="mc-table-scroll">
          <table className="mc-table">
            <thead>
              <tr>
                <th style={{ width: 42 }}>Pos</th>
                <th>Batter</th>
                <th>Role</th>
                <th>Dismissal</th>
                <th className="num">R</th>
                <th className="num">B</th>
                <th className="num">4s</th>
                <th className="num">6s</th>
                <th className="num">SR</th>
              </tr>
            </thead>
            <tbody>
              {activeInnings.batters.map((batter) => (
                <tr
                  key={batter.id}
                  className={batter.isAtCrease ? 'mc-row-highlight' : ''}
                >
                  <td className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    #{batter.battingPosition}
                  </td>
                  <td>
                    <span className="mc-player-cell">
                      <strong>
                        {batter.name}
                        {!batter.isOut ? '*' : ''}
                      </strong>
                      {batter.roleTag && (
                        <span className="mc-role-tag">{batter.roleTag}</span>
                      )}
                      <span className="mc-hand-pill">{batter.battingHand}</span>
                      {batter.isAtCrease && (
                        <span className="batting-indicator">Crease</span>
                      )}
                    </span>
                  </td>
                  <td>
                    <span className="mc-xi-role">{batter.playerRole}</span>
                  </td>
                  <td className="mc-dismissal-cell">{batter.dismissal}</td>
                  <td className="num tabular-nums">
                    <strong>{batter.runs}</strong>
                  </td>
                  <td className="num tabular-nums">{batter.balls}</td>
                  <td className="num tabular-nums">{batter.fours}</td>
                  <td className="num tabular-nums">{batter.sixes}</td>
                  <td className="num tabular-nums">{batter.strikeRate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mc-scorecard-summary">
          <div className="mc-extras-row">
            <span>Extras</span>
            <span className="tabular-nums">
              <strong>{activeInnings.extras.total}</strong> (b{' '}
              {activeInnings.extras.byes}, lb {activeInnings.extras.legByes}, w{' '}
              {activeInnings.extras.wides}, nb {activeInnings.extras.noBalls})
            </span>
          </div>
          <div className="mc-total-row">
            <span>Total</span>
            <span className="tabular-nums">
              <strong>
                {activeInnings.runs}/{activeInnings.wickets}
              </strong>{' '}
              ({activeInnings.overs} Ov, RR: {activeInnings.runRate})
            </span>
          </div>
          {activeInnings.didNotBat.length > 0 && (
            <div className="mc-dnb-row">
              <span className="modal-meta-label">Did not bat: </span>
              <span>{activeInnings.didNotBat.join(', ')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Fall of Wickets */}
      {activeInnings.fallOfWickets.length > 0 && (
        <div className="mc-panel">
          <h3 className="mc-panel-title">Fall of Wickets</h3>
          <div className="mc-fow-grid">
            {activeInnings.fallOfWickets.map((fow) => (
              <div key={fow.wicketNumber} className="mc-fow-chip tabular-nums">
                <strong>
                  {fow.wicketNumber}-{fow.score}
                </strong>
                <span>
                  {fow.batterName} ({fow.over} ov)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bowling Table */}
      <div className="mc-panel">
        <div className="mc-panel-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {bowlingTeam && <TeamLogo team={bowlingTeam} size="sm" />}
            <h3 className="mc-panel-title">
              {bowlingTeam?.name ?? 'Bowling'} — Bowling
            </h3>
          </div>
        </div>

        <div className="mc-table-scroll">
          <table className="mc-table">
            <thead>
              <tr>
                <th>Bowler</th>
                <th className="num">O</th>
                <th className="num">M</th>
                <th className="num">R</th>
                <th className="num">W</th>
                <th className="num">Econ</th>
              </tr>
            </thead>
            <tbody>
              {activeInnings.bowlers.map((bowler) => (
                <tr
                  key={bowler.id}
                  className={bowler.isBowling ? 'mc-row-highlight' : ''}
                >
                  <td>
                    <span className="mc-player-cell">
                      <strong>{bowler.name}</strong>
                      {bowler.isBowling && (
                        <span className="batting-indicator">Bowling</span>
                      )}
                    </span>
                  </td>
                  <td className="num tabular-nums">{bowler.overs}</td>
                  <td className="num tabular-nums">{bowler.maidens}</td>
                  <td className="num tabular-nums">{bowler.runs}</td>
                  <td className="num tabular-nums">
                    <strong>{bowler.wickets}</strong>
                  </td>
                  <td className="num tabular-nums">{bowler.economy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Partnerships */}
      {activeInnings.partnerships.length > 0 && (
        <div className="mc-panel">
          <h3 className="mc-panel-title">Partnerships</h3>
          <div className="mc-partnerships-list">
            {activeInnings.partnerships.map((p) => {
              const leftPct =
                p.totalRuns > 0
                  ? Math.round((p.batterOneRuns / p.totalRuns) * 100)
                  : 50;
              return (
                <div
                  key={p.wicketNumber}
                  className={`mc-partnership-row ${p.isCurrent ? 'current' : ''}`}
                >
                  <div className="mc-partnership-meta">
                    <span className="tabular-nums">
                      <strong>
                        {p.wicketNumber}
                        {p.wicketNumber === 1
                          ? 'st'
                          : p.wicketNumber === 2
                            ? 'nd'
                            : p.wicketNumber === 3
                              ? 'rd'
                              : 'th'}{' '}
                        Wkt
                      </strong>
                      {p.isCurrent ? ' (Active)' : ''}
                    </span>
                    <span className="tabular-nums">
                      <strong>{p.totalRuns} runs</strong> ({p.totalBalls} balls)
                    </span>
                  </div>
                  <div className="mc-partnership-names">
                    <span>
                      {p.batterOne}: {p.batterOneRuns} ({p.batterOneBalls})
                    </span>
                    <span>
                      {p.batterTwo}: {p.batterTwoRuns} ({p.batterTwoBalls})
                    </span>
                  </div>
                  <div className="mc-partnership-bar">
                    <div
                      className="mc-partnership-fill-left"
                      style={{ width: `${leftPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
