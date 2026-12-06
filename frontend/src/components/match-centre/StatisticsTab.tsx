import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import type {
  MatchCentreData,
  MatchCentreTabId,
  Team,
} from '../../types/cricket';
import { ShotMapGraphic } from './ShotMapTab';

interface StatisticsTabProps {
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
  onSelectTab: (tab: MatchCentreTabId) => void;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#0c1424',
  border: '1px solid rgba(148, 163, 184, 0.28)',
  borderRadius: '10px',
  color: '#f8fafc',
  fontSize: '12px',
};

export function StatisticsTab({
  centreData,
  teamsById,
  onSelectTab,
}: StatisticsTabProps) {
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
        <p>Match statistics and charts will populate once innings play begins.</p>
      </div>
    );
  }

  const activeInnings =
    inningsList.find((inn) => inn.id === selectedInningsId) ??
    defaultInnings ??
    inningsList[0];

  const overSeries = centreData.overSeriesByInnings[activeInnings.id] ?? [];
  const partnershipChartData = activeInnings.partnerships.map((p) => ({
    wicket: `W${p.wicketNumber}`,
    [p.batterOne]: p.batterOneRuns,
    batterOne: p.batterOneRuns,
    batterTwo: p.batterTwoRuns,
    totalRuns: p.totalRuns,
  }));

  const battingComparisonData = inningsList
    .flatMap((inn) => {
      const teamCode = teamsById[inn.battingTeamId]?.shortName ?? inn.battingTeamId;
      return inn.batters.slice(0, 3).map((b) => ({
        player: `${b.name} (${teamCode})`,
        runs: b.runs,
        strikeRate: Number(b.strikeRate),
      }));
    })
    .slice(0, 8);

  const bowlingComparisonData = inningsList
    .flatMap((inn) => {
      const teamCode = teamsById[inn.bowlingTeamId]?.shortName ?? inn.bowlingTeamId;
      return inn.bowlers.slice(0, 3).map((bw) => ({
        bowler: `${bw.name} (${teamCode})`,
        economy: Number(bw.economy),
        wickets: bw.wickets,
      }));
    })
    .slice(0, 8);

  const shotMapEvents = centreData.shotMapEvents.filter(
    (s) => s.inningsId === activeInnings.id,
  );

  return (
    <div className="mc-tab-stack">
      <div className="mc-filter-toolbar">
        <div className="filter-pills">
          {inningsList.map((inn) => {
            const team = teamsById[inn.battingTeamId];
            return (
              <button
                key={inn.id}
                type="button"
                className={`filter-pill ${inn.id === activeInnings.id ? 'active' : ''}`}
                onClick={() => setSelectedInningsId(inn.id)}
              >
                {team?.shortName ?? inn.battingTeamId.toUpperCase()} · {inn.label}
              </button>
            );
          })}
        </div>
        <span className="mc-sim-pill">Simulated Match Analytics</span>
      </div>

      <div className="mc-stats-grid">
        {/* 1. Runs Per Over */}
        <div className="mc-panel">
          <div className="mc-panel-head">
            <div>
              <h3 className="mc-panel-title">Runs Per Over</h3>
              <p className="mc-panel-sub">{activeInnings.label} scoring tempo</p>
            </div>
          </div>
          <div className="mc-chart-box">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={overSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="over" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="runs" name="Runs" fill="#14b8a6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Partnership Progression */}
        <div className="mc-panel">
          <div className="mc-panel-head">
            <div>
              <h3 className="mc-panel-title">Partnership Progression</h3>
              <p className="mc-panel-sub">Runs added per wicket stand</p>
            </div>
          </div>
          <div className="mc-chart-box">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={partnershipChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="wicket" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="batterOne"
                  name="Partner 1"
                  stackId="a"
                  fill="#38bdf8"
                />
                <Bar
                  dataKey="batterTwo"
                  name="Partner 2"
                  stackId="a"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Batting Comparison */}
        <div className="mc-panel">
          <div className="mc-panel-head">
            <div>
              <h3 className="mc-panel-title">Batting Comparison</h3>
              <p className="mc-panel-sub">Top contributors across innings</p>
            </div>
          </div>
          <div className="mc-chart-box">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={battingComparisonData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="player"
                  width={125}
                  stroke="#94a3b8"
                  fontSize={10.5}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="runs" name="Runs" fill="#38bdf8" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Bowling Comparison */}
        <div className="mc-panel">
          <div className="mc-panel-head">
            <div>
              <h3 className="mc-panel-title">Bowling Comparison</h3>
              <p className="mc-panel-sub">Economy rate &amp; wickets taken</p>
            </div>
          </div>
          <div className="mc-chart-box">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={bowlingComparisonData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="bowler"
                  width={125}
                  stroke="#94a3b8"
                  fontSize={10.5}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="economy" name="Economy" fill="#f59e0b" radius={[0, 4, 4, 0]} />
                <Bar dataKey="wickets" name="Wickets" fill="#ef4444" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Embedded Shot Map Preview */}
        <div className="mc-panel" style={{ alignItems: 'center' }}>
          <div className="mc-panel-head" style={{ width: '100%' }}>
            <div>
              <h3 className="mc-panel-title">Shot Map Snapshot</h3>
              <p className="mc-panel-sub">
                {activeInnings.label} · Simulated Trajectory
              </p>
            </div>
            <button
              type="button"
              className="section-action-link"
              onClick={() => onSelectTab('shot-map')}
            >
              <span>Interactive Shot Map</span>
              <ArrowRight size={13} />
            </button>
          </div>
          <ShotMapGraphic
            shots={shotMapEvents}
            perspectiveHand={shotMapEvents[0]?.batterHand ?? 'RHB'}
            compact
          />
        </div>

        {/* 6. Head-to-Head Player Statistics */}
        <div className="mc-panel">
          <div className="mc-panel-head">
            <div>
              <h3 className="mc-panel-title">Head-to-Head Player Statistics</h3>
              <p className="mc-panel-sub">Simulated sample batter vs bowler matchups</p>
            </div>
            <button
              type="button"
              className="section-action-link"
              onClick={() => onSelectTab('head-to-head')}
            >
              <span>Full H2H</span>
              <ArrowRight size={13} />
            </button>
          </div>
          <div className="mc-table-scroll">
            <table className="mc-table">
              <thead>
                <tr>
                  <th>Batter</th>
                  <th>Bowler</th>
                  <th className="num">B</th>
                  <th className="num">R</th>
                  <th className="num">Out</th>
                  <th className="num">SR</th>
                </tr>
              </thead>
              <tbody>
                {centreData.headToHead.playerMatchups.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.batter}</strong>
                    </td>
                    <td>{m.bowler}</td>
                    <td className="num tabular-nums">{m.balls}</td>
                    <td className="num tabular-nums">{m.runs}</td>
                    <td className="num tabular-nums">{m.dismissals}</td>
                    <td className="num tabular-nums">{m.strikeRate}</td>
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
