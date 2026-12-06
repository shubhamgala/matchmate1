import { useEffect } from 'react';
import {
  Calendar,
  Check,
  MapPin,
  Plus,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { Match, Team } from '../../types/cricket';
import { TeamLogo } from '../common/TeamLogo';

interface MatchDetailModalProps {
  match: Match | null;
  teamsById: Record<string, Team>;
  followedTeamIds: string[];
  onToggleFollow: (teamId: string) => void;
  onClose: () => void;
}

export function MatchDetailModal({
  match,
  teamsById,
  followedTeamIds,
  onToggleFollow,
  onClose,
}: MatchDetailModalProps) {
  useEffect(() => {
    if (!match) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [match, onClose]);

  if (!match) return null;

  const homeTeam = teamsById[match.homeTeamId];
  const awayTeam = teamsById[match.awayTeamId];
  if (!homeTeam || !awayTeam) return null;

  const displayedTeams =
    match.innings.length === 2
      ? [
          teamsById[match.innings[0].teamId] ?? homeTeam,
          teamsById[match.innings[1].teamId] ?? awayTeam,
        ]
      : [homeTeam, awayTeam];

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-match-title"
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-top">
          <div>
            <div className="match-badges" style={{ marginBottom: 8 }}>
              <span className="format-badge">{match.format}</span>
              {match.status === 'live' && (
                <span className="live-badge">
                  <span className="live-dot" aria-hidden="true" />
                  In Play · Sample
                </span>
              )}
              {match.status === 'upcoming' && (
                <span className="status-pill upcoming">Upcoming</span>
              )}
              {match.status === 'completed' && (
                <span className="status-pill completed">Completed</span>
              )}
              <span className="worth-it-chip tabular-nums">
                <Zap size={12} />
                Worth-It {match.worthItScore}/100 · {match.worthItTag}
              </span>
            </div>
            <h2 id="modal-match-title" className="view-hero-title">
              {homeTeam.name} vs {awayTeam.name}
            </h2>
            <p className="section-subtitle" style={{ marginTop: 4 }}>
              {match.series}
            </p>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close match details"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-scoreboard">
          {displayedTeams.map((team) => {
            const inning = match.innings.find((item) => item.teamId === team.id);
            const isFollowed = followedTeamIds.includes(team.id);

            return (
              <div key={team.id} className="match-team-row">
                <div className="match-team-left">
                  <TeamLogo team={team} size="md" />
                  <div>
                    <div className="match-team-name">
                      <span>{team.name}</span>
                      {inning?.isBatting && (
                        <span className="batting-indicator">Batting</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className={`follow-btn ${isFollowed ? 'following' : ''}`}
                      style={{ marginTop: 6, height: 26, fontSize: 11 }}
                      onClick={() => onToggleFollow(team.id)}
                    >
                      {isFollowed ? (
                        <>
                          <Check size={12} />
                          <span>Following</span>
                        </>
                      ) : (
                        <>
                          <Plus size={12} />
                          <span>Follow {team.shortName}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {inning ? (
                  <div style={{ textAlign: 'right' }}>
                    <div className="score-main tabular-nums">
                      {inning.runs}/{inning.wickets}{' '}
                      <span className="score-overs">({inning.overs} ov)</span>
                    </div>
                    {inning.runRate && (
                      <div className="score-overs tabular-nums">
                        CRR {inning.runRate}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="score-overs">Yet to play</span>
                )}
              </div>
            );
          })}

          <div
            style={{
              paddingTop: 10,
              borderTop: '1px solid var(--border-subtle)',
              fontSize: 13.5,
              color: 'var(--text-primary)',
              fontWeight: 500,
            }}
          >
            {match.statusText}
          </div>
        </div>

        <div className="modal-meta-grid">
          <div className="modal-meta-item">
            <div className="modal-meta-label">Venue</div>
            <div
              className="modal-meta-value"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <MapPin size={14} color="#38bdf8" />
              <span>
                {match.venue}, {match.city}
              </span>
            </div>
          </div>

          <div className="modal-meta-item">
            <div className="modal-meta-label">Schedule</div>
            <div
              className="modal-meta-value tabular-nums"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Calendar size={14} color="#f59e0b" />
              <span>
                {match.displayDate} · {match.displayTime}
              </span>
            </div>
          </div>

          {match.toss && (
            <div className="modal-meta-item" style={{ gridColumn: '1 / -1' }}>
              <div className="modal-meta-label">Toss</div>
              <div className="modal-meta-value">{match.toss}</div>
            </div>
          )}
        </div>

        {match.keyPerformers && match.keyPerformers.length > 0 && (
          <div>
            <div
              className="modal-meta-label"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 8,
              }}
            >
              <Trophy size={13} color="#10b981" />
              <span>Key Performers</span>
            </div>
            <div className="performer-pills">
              {match.keyPerformers.map((perf) => (
                <span key={perf} className="performer-pill">
                  {perf}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="assistant-response-box">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--accent-cyan)',
            }}
          >
            <Sparkles size={14} />
            <span>MATCHMATE Editorial Snapshot (Mock Data)</span>
          </div>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            {match.aiSnapshot}
          </p>
        </div>
      </div>
    </div>
  );
}
