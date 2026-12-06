import {
  ArrowLeft,
  Calendar,
  Check,
  MapPin,
  Plus,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import type { Match, MatchCentreData, Team } from '../../types/cricket';
import { TeamLogo } from '../common/TeamLogo';

interface MatchCentreHeaderProps {
  match: Match;
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
  followedTeamIds: string[];
  onToggleFollow: (teamId: string) => void;
  onBack: () => void;
}

export function MatchCentreHeader({
  match,
  centreData,
  teamsById,
  followedTeamIds,
  onToggleFollow,
  onBack,
}: MatchCentreHeaderProps) {
  const homeTeam = teamsById[match.homeTeamId];
  const awayTeam = teamsById[match.awayTeamId];

  if (!homeTeam || !awayTeam) return null;

  const getTeamInnings = (teamId: string) =>
    centreData.inningsDetails.filter((inn) => inn.battingTeamId === teamId);

  const renderTeamBlock = (team: Team, alignRight = false) => {
    const teamInnings = getTeamInnings(team.id);
    const isFollowed = followedTeamIds.includes(team.id);

    return (
      <div className={`mc-team-block ${alignRight ? 'right' : ''}`}>
        <div className={`mc-team-head ${alignRight ? 'right' : ''}`}>
          <TeamLogo team={team} size="lg" />
          <div className="mc-team-titles">
            <div className="mc-team-name-row">
              <h2 className="mc-team-name">{team.name}</h2>
              <button
                type="button"
                className={`follow-btn ${isFollowed ? 'following' : ''}`}
                style={{ height: 24, fontSize: 11, padding: '0 9px' }}
                onClick={() => onToggleFollow(team.id)}
              >
                {isFollowed ? (
                  <>
                    <Check size={11} />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <Plus size={11} />
                    <span>Follow</span>
                  </>
                )}
              </button>
            </div>
            <span className="mc-team-sub">{team.iccRankLabel}</span>
          </div>
        </div>

        <div className={`mc-team-innings-list ${alignRight ? 'right' : ''}`}>
          {teamInnings.length > 0 ? (
            teamInnings.map((inn) => (
              <div key={inn.id} className="mc-inn-score-pill tabular-nums">
                {match.format === 'TEST' && (
                  <span className="mc-inn-label">
                    {inn.inningsNumber <= 2 ? '1st Inn' : '2nd Inn'}
                  </span>
                )}
                <span className="mc-inn-runs">
                  {inn.runs}/{inn.wickets}
                  {inn.declared ? 'd' : ''}
                </span>
                <span className="mc-inn-overs">({inn.overs} ov)</span>
                <span className="mc-inn-crr">RR {inn.runRate}</span>
                {inn.isBatting && <span className="batting-indicator">Batting</span>}
              </div>
            ))
          ) : (
            <div className="mc-inn-score-pill">
              <span className="mc-inn-overs">Scheduled · {match.displayTime}</span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="mc-header-card" aria-label="Match Header">
      <div className="mc-header-topbar">
        <button type="button" className="mc-back-btn" onClick={onBack}>
          <ArrowLeft size={15} />
          <span>Back to Dashboard</span>
        </button>

        <div className="mc-header-badges">
          <span className={`format-badge ${match.format}`}>{match.format}</span>
          {match.status === 'live' && (
            <span className="live-badge">
              <span className="live-dot" aria-hidden="true" />
              In Play · Sample
            </span>
          )}
          {match.status === 'upcoming' && (
            <span className="status-pill upcoming">Upcoming Fixture</span>
          )}
          {match.status === 'completed' && (
            <span className="status-pill completed">Final Result</span>
          )}
          <span className="mc-sim-pill" title="Simulated Phase 2 cricket dataset">
            <ShieldAlert size={12} />
            <span>Simulated Match Data</span>
          </span>
        </div>
      </div>

      <div className="mc-series-row">
        <span className="mc-series-name">{match.series}</span>
        <span className="mc-venue-line">
          <MapPin size={13} color="#38bdf8" />
          <span>
            {match.venue}, {match.city}
          </span>
          <span className="mc-sep">·</span>
          <Calendar size={13} color="#f59e0b" />
          <span>
            {match.displayDate} ({match.displayTime})
          </span>
        </span>
      </div>

      <div className="mc-scoreboard-grid">
        {renderTeamBlock(homeTeam)}

        <div className="mc-vs-center">
          <span className="mc-vs-badge">VS</span>
          {match.target && match.requiredRunRate ? (
            <div className="mc-target-box tabular-nums">
              <span>Target {match.target}</span>
              <span>RRR {match.requiredRunRate}</span>
            </div>
          ) : (
            <span className="worth-it-chip tabular-nums">
              <Zap size={12} />
              <span>Worth-It {match.worthItScore}</span>
            </span>
          )}
        </div>

        {renderTeamBlock(awayTeam, true)}
      </div>

      <div className="mc-status-strip">
        <p className="mc-status-main">{match.statusText}</p>
        {match.toss && <span className="mc-toss-note">{match.toss}</span>}
      </div>
    </section>
  );
}
