import { useEffect, useId, useRef, useState } from 'react';
import gsap from 'gsap';
import type {
  WorthItScoreLabel,
  WorthItTensionLevel,
} from '../../services/worthItRadar';

export interface RadarScoreGaugeProps {
  score: number;
  tensionLevel: WorthItTensionLevel;
  categoryLabel: string;
  scoreLabel: WorthItScoreLabel;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  isLive?: boolean;
  isPaused?: boolean;
}

export type RadarHeatTier =
  | 'heat-calm'
  | 'heat-building'
  | 'heat-high'
  | 'heat-knife-edge'
  | 'heat-static';

export function getRadarHeatTier(score: number, isLive = true): RadarHeatTier {
  if (!isLive) return 'heat-static';
  if (score >= 80) return 'heat-knife-edge';
  if (score >= 60) return 'heat-high';
  if (score >= 40) return 'heat-building';
  return 'heat-calm';
}

const RADIUS = 42;
const REACTOR_OUTER_RADIUS = 53;
const REACTOR_INNER_RADIUS = 48.5;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

interface TensionPalette {
  stroke: string;
  track: string;
  glow: string;
  className: string;
}

const TENSION_PALETTES: Record<WorthItTensionLevel, TensionPalette> = {
  Calm: {
    stroke: '#14b8a6',
    track: 'rgba(20, 184, 166, 0.16)',
    glow: 'rgba(20, 184, 166, 0.28)',
    className: 'calm',
  },
  Building: {
    stroke: '#38bdf8',
    track: 'rgba(56, 189, 248, 0.16)',
    glow: 'rgba(56, 189, 248, 0.3)',
    className: 'building',
  },
  'High Tension': {
    stroke: '#f59e0b',
    track: 'rgba(245, 158, 11, 0.18)',
    glow: 'rgba(245, 158, 11, 0.3)',
    className: 'high-tension',
  },
  'Knife-Edge': {
    stroke: '#ef4444',
    track: 'rgba(239, 68, 68, 0.18)',
    glow: 'rgba(239, 68, 68, 0.34)',
    className: 'knife-edge',
  },
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(100, Math.max(0, value)));
}

/**
 * Deterministic circular progress gauge that animates its SVG arc and numeric
 * counter cleanly on initial mount or when the engine score changes.
 */
export function RadarScoreGauge({
  score,
  tensionLevel,
  categoryLabel,
  scoreLabel,
  size = 'md',
  isLive = true,
  isPaused = false,
}: RadarScoreGaugeProps) {
  const targetScore = clampScore(score);
  const palette = TENSION_PALETTES[tensionLevel];
  const heatTier = getRadarHeatTier(targetScore, isLive);
  const gradientId = useId();

  const [displayScore, setDisplayScore] = useState<number>(targetScore);
  const progressCircleRef = useRef<SVGCircleElement | null>(null);
  const reactorRingRef = useRef<SVGCircleElement | null>(null);
  const prevScoreRef = useRef<number>(0);

  useEffect(() => {
    const startValue = prevScoreRef.current;
    const endValue = targetScore;

    const circleEl = progressCircleRef.current;
    const targetOffset = CIRCUMFERENCE * (1 - endValue / 100);

    if (prefersReducedMotion() || typeof document === 'undefined') {
      prevScoreRef.current = endValue;
      setDisplayScore(endValue);
      if (circleEl) {
        circleEl.style.strokeDashoffset = `${targetOffset}`;
      }
      return;
    }

    if (startValue === endValue) {
      return;
    }

    const startOffset = CIRCUMFERENCE * (1 - startValue / 100);
    const tweenState = { value: startValue, offset: startOffset };
    const reactorEl = reactorRingRef.current;

    const ctx = gsap.context(() => {
      if (circleEl) {
        circleEl.style.strokeDashoffset = `${startOffset}`;
      }
      if (reactorEl) {
        gsap.fromTo(
          reactorEl,
          { opacity: 0.3, scale: 0.96, transformOrigin: '60px 60px' },
          {
            opacity: isLive && endValue >= 60 ? 0.85 : 0.5,
            scale: 1,
            duration: 0.65,
            ease: 'power2.out',
          },
        );
      }

      gsap.to(tweenState, {
        value: endValue,
        offset: targetOffset,
        duration: 0.72,
        ease: 'power2.out',
        onUpdate: () => {
          setDisplayScore(Math.round(tweenState.value));
          if (circleEl) {
            circleEl.style.strokeDashoffset = `${tweenState.offset}`;
          }
        },
        onComplete: () => {
          prevScoreRef.current = endValue;
          setDisplayScore(endValue);
          if (circleEl) {
            circleEl.style.strokeDashoffset = `${targetOffset}`;
          }
        },
      });
    });

    return () => {
      ctx.revert();
    };
  }, [targetScore]);

  const targetOffset = CIRCUMFERENCE * (1 - targetScore / 100);

  const isLargeGauge = size === 'lg' || size === 'hero';
  const strokeWidth = size === 'hero' ? 9.5 : size === 'lg' ? 8.5 : 8;

  return (
    <div
      className={`radar-gauge radar-gauge-${size} ${palette.className} ${heatTier} ${
        isPaused ? 'is-paused' : ''
      }`}
      role="img"
      aria-label={`${categoryLabel}: ${targetScore} out of 100 (${targetScore}/100), ${scoreLabel}, ${tensionLevel}`}
    >
      <div
        className="radar-gauge-ring-wrap"
        style={
          size === 'hero'
            ? {
                background: `radial-gradient(circle, ${palette.glow} 0%, rgba(6, 10, 18, 0) 68%)`,
              }
            : undefined
        }
      >
        <svg
          className="radar-gauge-svg"
          viewBox="0 0 120 120"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.stroke} stopOpacity="1" />
              <stop
                offset="100%"
                stopColor={
                  heatTier === 'heat-knife-edge' || heatTier === 'heat-high'
                    ? '#fb923c'
                    : '#38bdf8'
                }
                stopOpacity="0.95"
              />
            </linearGradient>
          </defs>
          <circle
            ref={reactorRingRef}
            className={`radar-reactor-outer ${heatTier}`}
            cx="60"
            cy="60"
            r={REACTOR_OUTER_RADIUS}
            stroke={palette.stroke}
            strokeWidth={size === 'hero' ? 1.6 : 1.1}
            strokeDasharray={size === 'hero' ? '4 7' : '2 6'}
            strokeOpacity={isLive && targetScore >= 60 ? 0.72 : 0.34}
            fill="none"
          />
          {size === 'hero' && (
            <circle
              className={`radar-reactor-inner ${heatTier}`}
              cx="60"
              cy="60"
              r={REACTOR_INNER_RADIUS}
              stroke={palette.stroke}
              strokeWidth={0.9}
              strokeDasharray="16 10 4 10"
              strokeOpacity={isLive ? 0.48 : 0.22}
              fill="none"
            />
          )}
          <circle
            className="radar-gauge-track"
            cx="60"
            cy="60"
            r={RADIUS}
            stroke={palette.track}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            ref={progressCircleRef}
            className="radar-gauge-progress"
            cx="60"
            cy="60"
            r={RADIUS}
            stroke={
              tensionLevel === 'Calm' || tensionLevel === 'Building'
                ? `url(#${gradientId})`
                : palette.stroke
            }
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={targetOffset}
            transform="rotate(-90 60 60)"
            style={{
              filter: `drop-shadow(0 0 ${isLargeGauge ? '12px' : '6px'} ${palette.glow})`,
            }}
          />
        </svg>

        <div className="radar-gauge-center tabular-nums">
          <span className="radar-gauge-value">{displayScore}</span>
          <span className="radar-gauge-cap">/100</span>
        </div>
      </div>

      <div className="radar-gauge-labels">
        <span className="radar-gauge-category">{categoryLabel}</span>
        <span className={`radar-gauge-score-label ${palette.className}`}>
          {scoreLabel}
        </span>
      </div>
    </div>
  );
}
