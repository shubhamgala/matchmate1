import {
  ArrowRight,
  CloudSun,
  Compass,
  FileText,
  Radio,
  ShieldAlert,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { annotateMatchCentreCommentary } from '../../services/cricketNotation';
import type {
  Match,
  MatchCentreData,
  MatchCentreTabId,
  Team,
} from '../../types/cricket';
import { UnderstandMatchSection } from './UnderstandMatchSection';

interface OverviewTabProps {
  match: Match;
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
  onSelectTab: (tab: MatchCentreTabId) => void;
}

export function OverviewTab({
  match,
  centreData,
  teamsById,
  onSelectTab,
}: OverviewTabProps) {
  const activeInnings =
    centreData.inningsDetails.find((inn) => inn.isBatting) ??
    centreData.inningsDetails[centreData.inningsDetails.length - 1];

  const activeBatters = activeInnings
    ? activeInnings.batters.filter((b) => !b.isOut)
    : [];
  const activeBowler = activeInnings
    ? activeInnings.bowlers.find((bw) => bw.isBowling) ?? activeInnings.bowlers[0]
    : undefined;
  const canonicalCommentary = annotateMatchCentreCommentary(centreData);
  const annotatedAllOvers = Object.values(canonicalCommentary.byInningsId)
    .flatMap((res) => res.overs);
  const recentOvers =
    annotatedAllOvers.length > 0
      ? annotatedAllOvers.slice(-2)
      : [];

  return (
    <div className="mc-tab-stack">
      <UnderstandMatchSection
        match={match}
        centreData={centreData}
        teamsById={teamsById}
      />

      <div className="mc-overview-grid">
        <div className="mc-overview-main">
          {activeInnings ? (
            <div className="mc-panel">
              <div className="mc-panel-head">
                <div>
                  <h3 className="mc-panel-title">
                    {activeInnings.label} · {activeInnings.runs}/{activeInnings.wickets} (
                    {activeInnings.overs} ov)
                  </h3>
                  <p className="mc-panel-sub">
                    Current Run Rate {activeInnings.runRate}
                    {match.target ? ` · Target ${match.target}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  className="section-action-link"
                  onClick={() => onSelectTab('scorecard')}
                >
                  <span>Full Scorecard</span>
                  <ArrowRight size={13} />
                </button>
              </div>

              <div className="mc-crease-grid">
                <div className="mc-crease-card">
                  <div className="modal-meta-label">
                    {match.status === 'live' ? 'Batters at Crease' : 'Unbeaten / Top Batters'}
                  </div>
                  <div className="mc-mini-rows">
                    {(activeBatters.length > 0
                      ? activeBatters
                      : activeInnings.batters.slice(0, 2)
                    ).map((batter) => (
                      <div key={batter.id} className="mc-mini-row">
                        <span className="mc-mini-name">
                          #{batter.battingPosition} {batter.name}
                          {batter.isAtCrease ? '*' : ''}
                        </span>
                        <span className="mc-mini-stat tabular-nums">
                          <strong>{batter.runs}</strong> ({batter.balls}) · {batter.fours}x4{' '}
                          {batter.sixes}x6 · SR {batter.strikeRate}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {activeBowler && (
                  <div className="mc-crease-card">
                    <div className="modal-meta-label">
                      {match.status === 'live' ? 'Active Bowler' : 'Lead Spell'}
                    </div>
                    <div className="mc-mini-rows">
                      <div className="mc-mini-row">
                        <span className="mc-mini-name">{activeBowler.name}</span>
                        <span className="mc-mini-stat tabular-nums">
                          <strong>
                            {activeBowler.wickets}/{activeBowler.runs}
                          </strong>{' '}
                          ({activeBowler.overs} ov) · Econ {activeBowler.economy}
                        </span>
                      </div>
                      {activeInnings.partnerships.length > 0 && (
                        <div className="mc-mini-row">
                          <span className="mc-mini-label">Latest Stand</span>
                          <span className="mc-mini-stat tabular-nums">
                            {
                              activeInnings.partnerships[
                                activeInnings.partnerships.length - 1
                              ].totalRuns
                            }{' '}
                            runs (
                            {
                              activeInnings.partnerships[
                                activeInnings.partnerships.length - 1
                              ].totalBalls
                            }{' '}
                            balls)
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="mc-panel">
              <div className="mc-panel-head">
                <h3 className="mc-panel-title">Pre-Match Preview</h3>
                <span className="status-pill upcoming">Starts {match.displayDate}</span>
              </div>
              <p className="mc-body-text">
                This fixture has not started yet. Inspect simulated Head-to-Head matchups and probable Playing XI tabs ahead of the toss.
              </p>
            </div>
          )}

          <div className="mc-panel">
            <div className="mc-panel-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Radio size={15} color="#f87171" />
                <h3 className="mc-panel-title">Recent Overs Snapshot</h3>
              </div>
              <button
                type="button"
                className="section-action-link"
                onClick={() => onSelectTab('commentary')}
              >
                <span>Ball-by-Ball Commentary</span>
                <ArrowRight size={13} />
              </button>
            </div>

            {recentOvers.length > 0 ? (
              <div className="mc-recent-overs-list">
                {recentOvers.map((over) => (
                  <div key={`${over.inningsId}-${over.overNumber}`} className="mc-recent-over-box">
                    <div className="mc-recent-over-top">
                      <span className="mc-over-tag tabular-nums">
                        Over {over.overNumber} · {over.canonicalRangeLabel} · {over.bowlerName}
                      </span>
                      <span className="mc-over-score tabular-nums">
                        {over.runsInOver} runs · {over.scoreAfterOver}
                      </span>
                    </div>
                    <div className="mc-ball-chips">
                      {over.deliveries.map((del) => (
                        <span
                          key={del.id}
                          className={`mc-ball-pill outcome-${del.outcome}`}
                          data-source-ball={del.ballNumber}
                          title={`Ball ${del.canonicalBallLabel}: ${del.text}`}
                        >
                          {del.extrasLabel ?? del.outcome}
                        </span>
                      ))}
                    </div>
                    <p className="mc-panel-sub">{over.summary}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mc-body-text">
                Ball-by-ball commentary will populate once play begins.
              </p>
            )}
          </div>

          <div className="mc-panel">
            <div className="mc-panel-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={15} color="#38bdf8" />
                <h3 className="mc-panel-title">Quick Navigation</h3>
              </div>
            </div>
            <p className="mc-body-text">{match.aiSnapshot}</p>
            <div className="mc-quick-links">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onSelectTab('shot-map')}
              >
                <Compass size={14} color="#14b8a6" />
                <span>Shot Map</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onSelectTab('statistics')}
              >
                <FileText size={14} color="#38bdf8" />
                <span>Analytics &amp; Charts</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onSelectTab('playing-xi')}
              >
                <Trophy size={14} color="#f59e0b" />
                <span>Playing XI</span>
              </button>
            </div>
          </div>
        </div>

        <aside className="mc-overview-side">
          {match.keyPerformers && match.keyPerformers.length > 0 && (
            <div className="mc-panel">
              <h3 className="mc-panel-title">Standout Performers</h3>
              <div className="performer-pills">
                {match.keyPerformers.map((perf) => (
                  <span key={perf} className="performer-pill">
                    {perf}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="mc-panel">
            <h3 className="mc-panel-title">Venue &amp; Conditions</h3>
            <div className="mc-info-list">
              <div className="mc-info-item">
                <span className="modal-meta-label">Ground</span>
                <span className="mc-info-val">
                  {match.venue}, {match.city}
                </span>
              </div>
              <div className="mc-info-item">
                <span className="modal-meta-label">Pitch Note</span>
                <span className="mc-info-val">{centreData.pitchNote}</span>
              </div>
              <div className="mc-info-item">
                <span className="modal-meta-label">Weather</span>
                <span
                  className="mc-info-val"
                  style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                >
                  <CloudSun size={14} color="#f59e0b" />
                  <span>{centreData.weatherNote}</span>
                </span>
              </div>
              <div className="mc-info-item">
                <span className="modal-meta-label">Squads</span>
                <span className="mc-info-val">
                  {teamsById[match.homeTeamId]?.name} vs {teamsById[match.awayTeamId]?.name}
                </span>
              </div>
            </div>
          </div>

          <div className="mc-panel mc-sim-box">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                color: 'var(--accent-cyan)',
                fontWeight: 600,
                fontSize: 12.5,
              }}
            >
              <ShieldAlert size={14} />
              <span>Simulated Sample Data Notice</span>
            </div>
            <p className="mc-panel-sub">{centreData.officialsNote}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
