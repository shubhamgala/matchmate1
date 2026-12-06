import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Flame,
  Gauge,
  Handshake,
  HelpCircle,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { defaultMatchExplanationProvider } from '../../services/matchIntelligence';
import type {
  ExplanationMode,
  Match,
  MatchCentreData,
  Team,
} from '../../types/cricket';

interface UnderstandMatchSectionProps {
  match: Match;
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
}

export function UnderstandMatchSection({
  match,
  centreData,
  teamsById,
}: UnderstandMatchSectionProps) {
  const [mode, setMode] = useState<ExplanationMode>('simple');

  const insight = useMemo(
    () =>
      defaultMatchExplanationProvider.generateExplanation(
        { match, centreData, teamsById },
        mode,
      ),
    [match, centreData, teamsById, mode],
  );

  return (
    <section className="mc-understand-panel" aria-labelledby="understand-match-heading">
      <div className="mc-panel-head">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <BookOpen size={17} color="#14b8a6" />
            <h3 id="understand-match-heading" className="mc-panel-title" style={{ fontSize: 17 }}>
              Understand the Match
            </h3>
            <span className="mc-sim-pill">{insight.providerLabel}</span>
          </div>
          <p className="mc-panel-sub" style={{ marginTop: 4 }}>
            {mode === 'simple'
              ? 'Plain-language match breakdown for casual and new cricket viewers.'
              : 'Context-aware tactical breakdown using scoring pace, wickets, and run-rate pressure.'}
          </p>
        </div>

        <div className="mc-mode-toggle" role="group" aria-label="Explanation mode">
          <button
            type="button"
            className={`mc-mode-btn ${mode === 'simple' ? 'active' : ''}`}
            onClick={() => setMode('simple')}
            aria-pressed={mode === 'simple'}
          >
            Simple
          </button>
          <button
            type="button"
            className={`mc-mode-btn ${mode === 'advanced' ? 'active' : ''}`}
            onClick={() => setMode('advanced')}
            aria-pressed={mode === 'advanced'}
          >
            Advanced
          </button>
        </div>
      </div>

      {/* 6 Core Match Intelligence Cards */}
      <div className="mc-understand-grid">
        <article className="mc-intel-card highlight">
          <div className="mc-intel-kicker">
            <TrendingUp size={14} color="#14b8a6" />
            <span>Who Is Dominating &amp; Why</span>
          </div>
          <h4 className="mc-intel-headline">{insight.whoIsDominating.headline}</h4>
          <p className="mc-intel-body">{insight.whoIsDominating.detail}</p>
        </article>

        <article className="mc-intel-card">
          <div className="mc-intel-kicker">
            <Gauge size={14} color="#38bdf8" />
            <span>Current Match Situation</span>
          </div>
          <h4 className="mc-intel-headline">{insight.matchSituation.headline}</h4>
          <p className="mc-intel-body">{insight.matchSituation.detail}</p>
        </article>

        <article className="mc-intel-card">
          <div className="mc-intel-kicker">
            <Award size={14} color="#10b981" />
            <span>Best Batter So Far</span>
          </div>
          <h4 className="mc-intel-headline">{insight.bestBatter.headline}</h4>
          <p className="mc-intel-body">{insight.bestBatter.detail}</p>
        </article>

        <article className="mc-intel-card">
          <div className="mc-intel-kicker">
            <Shield size={14} color="#f59e0b" />
            <span>Most Effective Bowler</span>
          </div>
          <h4 className="mc-intel-headline">{insight.mostEffectiveBowler.headline}</h4>
          <p className="mc-intel-body">{insight.mostEffectiveBowler.detail}</p>
        </article>

        <article className="mc-intel-card">
          <div className="mc-intel-kicker">
            <Handshake size={14} color="#38bdf8" />
            <span>Best Partnership</span>
          </div>
          <h4 className="mc-intel-headline">{insight.bestPartnership.headline}</h4>
          <p className="mc-intel-body">{insight.bestPartnership.detail}</p>
        </article>

        <article className="mc-intel-card">
          <div className="mc-intel-kicker">
            <Flame size={14} color="#f87171" />
            <span>Biggest Turning Point</span>
          </div>
          <h4 className="mc-intel-headline">{insight.turningPoint.headline}</h4>
          <p className="mc-intel-body">{insight.turningPoint.detail}</p>
        </article>
      </div>

      {/* Stat Concepts Explainer */}
      <div className="mc-glossary-strip">
        <div className="mc-glossary-header">
          <HelpCircle size={14} color="#38bdf8" />
          <span>
            {mode === 'simple'
              ? 'Cricket Stats Made Simple'
              : 'Key Tactical Metrics Explained'}
          </span>
        </div>
        <div className="mc-glossary-grid">
          {insight.statConcepts.map((item) => (
            <div key={item.term} className="mc-glossary-card">
              <div className="mc-glossary-top">
                <strong>{item.term}</strong>
                <span className="mc-glossary-ex tabular-nums">{item.valueExample}</span>
              </div>
              <p className="mc-intel-body">{item.explanation}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
