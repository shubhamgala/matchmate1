import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { annotateInningsCommentary } from '../../services/cricketNotation';
import type { MatchCentreData, Team } from '../../types/cricket';

interface CommentaryTabProps {
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
}

type CommentaryFilter = 'all' | 'boundaries' | 'wickets';

export function CommentaryTab({ centreData, teamsById }: CommentaryTabProps) {
  const inningsList = centreData.inningsDetails;
  const defaultInnings =
    inningsList.find((inn) => inn.isBatting) ??
    inningsList[inningsList.length - 1];

  const [selectedInningsId, setSelectedInningsId] = useState<string>(
    defaultInnings?.id ?? '',
  );
  const [filter, setFilter] = useState<CommentaryFilter>('all');

  const activeInnings =
    inningsList.find((inn) => inn.id === selectedInningsId) ??
    defaultInnings ??
    inningsList[0];

  if (!activeInnings) {
    return (
      <div className="empty-state">
        <p>Ball-by-ball commentary will be available once play starts.</p>
      </div>
    );
  }

  const rawOversForInnings = centreData.overCommentary
    .filter((group) => group.inningsId === activeInnings.id)
    .sort((a, b) => a.overNumber - b.overNumber);

  const canonicalResult = annotateInningsCommentary(
    activeInnings,
    rawOversForInnings,
  );

  const filteredOvers = canonicalResult.overs
    .map((over) => {
      const deliveries = over.deliveries.filter((del) => {
        if (filter === 'boundaries') return Boolean(del.isBoundary);
        if (filter === 'wickets') return Boolean(del.isWicket);
        return true;
      });
      return { ...over, deliveries };
    })
    .filter((over) => over.deliveries.length > 0);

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
                {team?.shortName ?? inn.battingTeamId.toUpperCase()} · {inn.runs}/
                {inn.wickets}
              </button>
            );
          })}
        </div>

        <div className="filter-pills">
          {(
            [
              ['all', 'All Deliveries'],
              ['boundaries', 'Boundaries (4s / 6s)'],
              ['wickets', 'Wickets'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`filter-pill ${filter === id ? 'active' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {canonicalResult.notationWarnings.length > 0 && (
        <div className="pb-warnings-box" role="status">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Delivery Notation Alignment: </strong>
            <span>{canonicalResult.notationWarnings.join(' · ')}</span>
          </div>
        </div>
      )}

      {filteredOvers.length === 0 ? (
        <div className="empty-state">
          <p>No deliveries in this sample slice match the selected filter.</p>
        </div>
      ) : (
        <div className="mc-commentary-overs">
          {filteredOvers.map((over) => (
            <article
              key={`${over.inningsId}-${over.overNumber}`}
              className="mc-panel"
            >
              <div className="mc-over-banner">
                <div>
                  <span className="mc-over-tag tabular-nums">
                    Over {over.overNumber} · {over.canonicalRangeLabel} · {over.bowlerName}
                  </span>
                  <p className="mc-panel-sub" style={{ marginTop: 4 }}>
                    {over.summary}
                  </p>
                </div>
                <div className="mc-over-banner-right tabular-nums">
                  <span>{over.runsInOver} runs</span>
                  {over.wicketsInOver > 0 && (
                    <span className="mc-wkt-chip">
                      {over.wicketsInOver} wkt
                    </span>
                  )}
                  <strong>{over.scoreAfterOver}</strong>
                </div>
              </div>

              <div className="mc-deliveries-list">
                {over.deliveries.map((del) => (
                  <div
                    key={del.id}
                    className={`mc-delivery-row ${
                      del.isWicket
                        ? 'wicket'
                        : del.isBoundary
                          ? 'boundary'
                          : ''
                    }`}
                  >
                    <span
                      className="mc-ball-num tabular-nums"
                      data-source-ball={del.ballNumber}
                      title={
                        del.hasSourceNotationConflict
                          ? `Canonical ${del.canonicalBallLabel} (source label ${del.ballNumber})`
                          : `Ball ${del.canonicalBallLabel}`
                      }
                    >
                      {del.canonicalBallLabel}
                    </span>
                    <span className={`mc-ball-pill outcome-${del.outcome}`}>
                      {del.extrasLabel ?? del.outcome}
                    </span>
                    <div className="mc-delivery-body">
                      <div className="mc-delivery-headline">
                        <strong>
                          {del.bowler} to {del.batter}
                        </strong>
                        {del.dismissalType && (
                          <span className="mc-wkt-chip">{del.dismissalType}</span>
                        )}
                      </div>
                      <p className="mc-delivery-text">{del.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
