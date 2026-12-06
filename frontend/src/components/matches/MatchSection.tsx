import type { ReactNode } from 'react';
import type { Match, MatchStatus, Team } from '../../types/cricket';
import type { WorthItMatchAnalysis } from '../../services/worthItRadar';
import { MatchCard } from './MatchCard';

interface MatchSectionProps {
  id: string;
  title: string;
  subtitle?: string;
  variant: MatchStatus;
  icon: ReactNode;
  matches: Match[];
  teamsById: Record<string, Team>;
  followedTeamIds: string[];
  radarAnalysesById?: Record<string, WorthItMatchAnalysis>;
  onSelectMatch: (match: Match) => void;
  emptyMessage?: string;
  gridClassName?: string;
  headerAction?: ReactNode;
}

export function MatchSection({
  id,
  title,
  subtitle,
  variant,
  icon,
  matches,
  teamsById,
  followedTeamIds,
  radarAnalysesById,
  onSelectMatch,
  emptyMessage = 'No matches match your current filter.',
  gridClassName = '',
  headerAction,
}: MatchSectionProps) {
  return (
    <section className="section-block" aria-labelledby={id}>
      <div className="section-header">
        <div className="section-title-group">
          <span className={`section-icon-wrap ${variant}`}>{icon}</span>
          <h2 id={id} className="section-title">
            {title}
          </h2>
          <span className="section-count tabular-nums">{matches.length}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          {subtitle && <p className="section-subtitle">{subtitle}</p>}
          {headerAction}
        </div>
      </div>

      {matches.length === 0 ? (
        <div className="empty-state">
          <p>{emptyMessage}</p>
        </div>
      ) : (
        <div className={`matches-grid ${gridClassName}`.trim()}>
          {matches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              teamsById={teamsById}
              followedTeamIds={followedTeamIds}
              radarAnalysis={radarAnalysesById?.[match.id]}
              onSelectMatch={onSelectMatch}
            />
          ))}
        </div>
      )}
    </section>
  );
}
