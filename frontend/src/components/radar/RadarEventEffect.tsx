import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { Flame, Shield, Sparkles, Trophy, Zap } from 'lucide-react';
import type {
  Match,
  MatchCentreData,
  Team,
} from '../../types/cricket';
import { annotateMatchCentreCommentary } from '../../services/cricketNotation';

export type RadarCricketEventKind =
  | 'four'
  | 'six'
  | 'wicket'
  | 'dot-ball'
  | 'maiden-over'
  | 'partnership-milestone';

export interface RadarPlaybackEvent {
  id: string;
  kind: RadarCricketEventKind;
  label: string;
  headline: string;
  detail: string;
  ballOrOver?: string;
  isSimulatedDemo: true;
}

const EVENT_LABELS: Record<RadarCricketEventKind, string> = {
  four: 'FOUR',
  six: 'SIX',
  wicket: 'WICKET',
  'dot-ball': 'DOT BALL',
  'maiden-over': 'MAIDEN OVER',
  'partnership-milestone': '50+ STAND',
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Extracts only verified deliveries, maidens, and 50+ partnerships already present
 * in MatchCentreData without inventing deliveries or simulating fake live pushes.
 */
export function extractVerifiedPlaybackEvents(
  match: Match | null | undefined,
  centreData: MatchCentreData | null | undefined,
  teamsById: Record<string, Team>,
): RadarPlaybackEvent[] {
  if (!match || !centreData) return [];

  const events: RadarPlaybackEvent[] = [];

  const canonicalNotation = annotateMatchCentreCommentary(centreData);

  for (const group of centreData.overCommentary) {
    if (group.runsInOver === 0 && group.deliveries.length >= 6) {
      events.push({
        id: `${match.id}-maiden-${group.inningsId}-${group.overNumber}`,
        kind: 'maiden-over',
        label: EVENT_LABELS['maiden-over'],
        headline: `Maiden Over by ${group.bowlerName}`,
        detail: group.summary,
        ballOrOver: `Ov ${group.overNumber}`,
        isSimulatedDemo: true,
      });
    }

    for (const delivery of group.deliveries) {
      const displayBall =
        canonicalNotation.byDeliveryId[delivery.id]?.canonicalBallLabel ??
        delivery.canonicalBallNumber ??
        delivery.ballNumber;
      if (delivery.isWicket || delivery.outcome === 'W') {
        events.push({
          id: `${match.id}-del-${delivery.id}`,
          kind: 'wicket',
          label: EVENT_LABELS.wicket,
          headline: `WICKET (${displayBall}): ${delivery.batter} out b ${delivery.bowler}`,
          detail: delivery.text,
          ballOrOver: displayBall,
          isSimulatedDemo: true,
        });
      } else if (delivery.outcome === '6') {
        events.push({
          id: `${match.id}-del-${delivery.id}`,
          kind: 'six',
          label: EVENT_LABELS.six,
          headline: `SIX (${displayBall}): ${delivery.batter} off ${delivery.bowler}`,
          detail: delivery.text,
          ballOrOver: displayBall,
          isSimulatedDemo: true,
        });
      } else if (delivery.outcome === '4') {
        events.push({
          id: `${match.id}-del-${delivery.id}`,
          kind: 'four',
          label: EVENT_LABELS.four,
          headline: `FOUR (${displayBall}): ${delivery.batter} off ${delivery.bowler}`,
          detail: delivery.text,
          ballOrOver: displayBall,
          isSimulatedDemo: true,
        });
      } else if (delivery.outcome === '0') {
        events.push({
          id: `${match.id}-del-${delivery.id}`,
          kind: 'dot-ball',
          label: EVENT_LABELS['dot-ball'],
          headline: `Dot Ball (${displayBall}): ${delivery.bowler} to ${delivery.batter}`,
          detail: delivery.text,
          ballOrOver: displayBall,
          isSimulatedDemo: true,
        });
      }
    }
  }

  for (const inn of centreData.inningsDetails) {
    const teamShort =
      teamsById[inn.battingTeamId]?.shortName ?? inn.battingTeamId.toUpperCase();
    for (const stand of inn.partnerships) {
      if (stand.totalRuns >= 50) {
        events.push({
          id: `${match.id}-stand-${inn.id}-w${stand.wicketNumber}`,
          kind: 'partnership-milestone',
          label: EVENT_LABELS['partnership-milestone'],
          headline: `${teamShort} ${stand.totalRuns}-Run Stand (${stand.totalBalls}b)`,
          detail: `${stand.batterOne} (${stand.batterOneRuns}) & ${stand.batterTwo} (${stand.batterTwoRuns}) for wicket #${stand.wicketNumber}.`,
          ballOrOver: `Wkt ${stand.wicketNumber}`,
          isSimulatedDemo: true,
        });
      }
    }
  }

  return events;
}

function EventIcon({ kind }: { kind: RadarCricketEventKind }) {
  if (kind === 'six') return <Flame size={14} aria-hidden="true" />;
  if (kind === 'four') return <Zap size={14} aria-hidden="true" />;
  if (kind === 'wicket') return <Zap size={14} aria-hidden="true" />;
  if (kind === 'maiden-over' || kind === 'dot-ball') {
    return <Shield size={14} aria-hidden="true" />;
  }
  return <Trophy size={14} aria-hidden="true" />;
}

export interface RadarEventEffectProps {
  event: RadarPlaybackEvent | null;
  /** Incremented only when a user activates/steps a verified playback event. */
  triggerKey: number;
}

/**
 * Reusable non-obstructive visual effect overlay + readout triggered solely by
 * verified playback selections (never on unrelated React re-renders).
 */
export function RadarEventEffect({
  event,
  triggerKey,
}: RadarEventEffectProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef<number>(0);

  useEffect(() => {
    if (!event || triggerKey === 0 || triggerKey === lastTriggerRef.current) {
      return;
    }
    lastTriggerRef.current = triggerKey;

    const el = rootRef.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      if (event.kind === 'four') {
        gsap.fromTo(
          '.radar-fx-streak',
          { xPercent: -110, opacity: 0.9 },
          { xPercent: 120, opacity: 0, duration: 0.65, ease: 'power3.out' },
        );
      } else if (event.kind === 'six') {
        gsap.fromTo(
          '.radar-fx-burst',
          { scale: 0.55, opacity: 0.85 },
          { scale: 1.5, opacity: 0, duration: 0.78, ease: 'power2.out' },
        );
      } else if (event.kind === 'wicket') {
        gsap.fromTo(
          '.radar-fx-impact',
          { opacity: 0.75, scale: 0.98 },
          { opacity: 0, scale: 1.03, duration: 0.65, ease: 'power2.out' },
        );
      } else if (event.kind === 'dot-ball') {
        gsap.fromTo(
          '.radar-fx-stop',
          { opacity: 0.55, scaleX: 0.4 },
          { opacity: 0, scaleX: 1, duration: 0.45, ease: 'power2.out' },
        );
      } else if (event.kind === 'maiden-over') {
        gsap.fromTo(
          '.radar-fx-maiden',
          { opacity: 0.65, xPercent: -40 },
          { opacity: 0, xPercent: 40, duration: 0.7, ease: 'power1.out' },
        );
      } else if (event.kind === 'partnership-milestone') {
        gsap.fromTo(
          '.radar-fx-milestone',
          { opacity: 0.7, scale: 0.94 },
          { opacity: 0, scale: 1.04, duration: 0.75, ease: 'power2.out' },
        );
      }

      gsap.fromTo(
        '.radar-fx-banner',
        { opacity: 0, y: 6 },
        { opacity: 1, y: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity' },
      );
    }, el);

    return () => ctx.revert();
  }, [event, triggerKey]);

  if (!event) return null;

  return (
    <div
      ref={rootRef}
      className={`radar-fx-container fx-${event.kind}`}
      aria-live="polite"
    >
      <div className="radar-fx-stage" aria-hidden="true">
        {event.kind === 'four' && <span className="radar-fx-streak" />}
        {event.kind === 'six' && <span className="radar-fx-burst" />}
        {event.kind === 'wicket' && <span className="radar-fx-impact" />}
        {event.kind === 'dot-ball' && <span className="radar-fx-stop" />}
        {event.kind === 'maiden-over' && <span className="radar-fx-maiden" />}
        {event.kind === 'partnership-milestone' && (
          <span className="radar-fx-milestone" />
        )}
      </div>

      <div className={`radar-fx-banner fx-${event.kind}`}>
        <div className="radar-fx-banner-left">
          <span className={`radar-fx-pill fx-${event.kind}`}>
            <EventIcon kind={event.kind} />
            <span>{event.label}</span>
          </span>
          <div className="radar-fx-text">
            <strong>{event.headline}</strong>
            <span>{event.detail}</span>
          </div>
        </div>
        <span className="radar-demo-badge">
          <Sparkles size={11} aria-hidden="true" />
          <span>DEMO SIMULATION</span>
        </span>
      </div>
    </div>
  );
}
