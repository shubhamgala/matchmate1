import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  RotateCcw,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BattingHand,
  FieldZone,
  MatchCentreData,
  ShotMapEvent,
  ShotOutcomeType,
  ShotType,
  Team,
} from '../../types/cricket';
import {
  BATTER_CREASE_Y_NORM,
  getBatContactNorm,
  getZoneAngleDeg,
} from '../../data/shotMapBuilder';

export type ShotMapViewMode = 'complete' | 'boundary' | 'individual';

interface ShotMapGraphicProps {
  shots: ShotMapEvent[];
  perspectiveHand?: BattingHand | 'MIXED';
  compact?: boolean;
  selectedShotId?: string | null;
  onSelectShot?: (shot: ShotMapEvent) => void;
  zoom?: number;
  trajectoryOpacity?: number;
}

const OUTCOME_COLOR: Record<ShotOutcomeType, string> = {
  '0': '#64748b',
  '1': '#94a3b8',
  '2': '#38bdf8',
  '3': '#38bdf8',
  '4': '#10b981',
  '6': '#f59e0b',
  W: '#ef4444',
};

const FIELD_ZONES: FieldZone[] = [
  'Straight',
  'Long-Off',
  'Cover',
  'Point',
  'Third Man',
  'Fine Leg',
  'Square Leg',
  'Mid-Wicket',
  'Long-On',
];

const OUTCOME_LAYER_ORDER: Record<ShotOutcomeType, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '6': 5,
  W: 6,
};

function rayDistanceToCircle(
  cx: number,
  cy: number,
  R: number,
  ox: number,
  oy: number,
  dx: number,
  dy: number,
): number {
  const rx = ox - cx;
  const ry = oy - cy;
  const b = rx * dx + ry * dy;
  const c = rx * rx + ry * ry - R * R;
  return -b + Math.sqrt(Math.max(0, b * b - c));
}

export function ShotMapGraphic({
  shots,
  perspectiveHand = 'RHB',
  compact = false,
  selectedShotId = null,
  onSelectShot,
  zoom = 1,
  trajectoryOpacity = 0.85,
}: ShotMapGraphicProps) {
  const size = compact ? 310 : 480;
  const cx = size / 2;
  const cy = size / 2;
  const boundaryRadius = compact ? 114 : 172;
  const innerRadius = boundaryRadius * 0.48;

  // Align pitch creases with BATTER_CREASE_Y_NORM so SVG crease & coordinates match 1:1
  const batterCreaseY = cy + BATTER_CREASE_Y_NORM * boundaryRadius;
  const topCreaseY = cy - BATTER_CREASE_Y_NORM * boundaryRadius;
  const pitchWidth = compact ? 18 : 24;
  const pitchPad = compact ? 7 : 10;
  const pitchTopY = topCreaseY - pitchPad;
  const pitchBottomY = batterCreaseY + pitchPad;

  const labelHand: BattingHand = perspectiveHand === 'LHB' ? 'LHB' : 'RHB';

  const selectedShot = useMemo(
    () => (selectedShotId ? shots.find((s) => s.id === selectedShotId) ?? null : null),
    [shots, selectedShotId],
  );

  const sortedShots = useMemo(() => {
    return [...shots].sort((a, b) => {
      if (a.id === selectedShot?.id) return 1;
      if (b.id === selectedShot?.id) return -1;
      return OUTCOME_LAYER_ORDER[a.outcome] - OUTCOME_LAYER_ORDER[b.outcome];
    });
  }, [shots, selectedShot?.id]);

  // Dynamic viewBox for crisp vector zoom
  const safeZoom = Math.max(0.8, Math.min(2.5, zoom));
  const vbSize = size / safeZoom;
  const vbX = cx - vbSize / 2;
  const vbY = cy - vbSize / 2;

  const stanceOffset = labelHand === 'RHB' ? -6 : 6;

  return (
    <div className="mc-wagon-svg-wrap">
      <svg
        width={size}
        height={size}
        viewBox={`${vbX} ${vbY} ${vbSize} ${vbSize}`}
        role="img"
        aria-label="Cricket Shot Map visualization showing pitch, creases, batter stance, delivery bounce, and shot trajectories"
        style={{ maxWidth: '100%', height: 'auto' }}
      >
        <defs>
          <radialGradient
            id={`shot-turf-${compact ? 'c' : 'f'}`}
            cx="50%"
            cy="50%"
            r="58%"
          >
            <stop offset="0%" stopColor="#103033" />
            <stop offset="70%" stopColor="#091f26" />
            <stop offset="100%" stopColor="#06121b" />
          </radialGradient>
        </defs>

        {/* Stadium Outfield + Beyond Boundary Rope Margin for Sixes */}
        <circle
          cx={cx}
          cy={cy}
          r={boundaryRadius}
          fill={`url(#shot-turf-${compact ? 'c' : 'f'})`}
          stroke="rgba(20, 184, 166, 0.6)"
          strokeWidth="2.2"
        />

        {/* 30-yard Inner Circle */}
        <circle
          cx={cx}
          cy={cy}
          r={innerRadius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.25)"
          strokeDasharray="4 4"
        />

        {/* Off Side / Leg Side & Batting-End Orientation */}
        {!compact && (
          <>
            <rect
              x={cx + boundaryRadius * 0.45}
              y={10}
              width={72}
              height={18}
              rx={9}
              fill="rgba(20, 184, 166, 0.14)"
              stroke="rgba(20, 184, 166, 0.35)"
            />
            <text
              x={cx + boundaryRadius * 0.45 + 36}
              y={22}
              textAnchor="middle"
              fill="#5eead4"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="0.08em"
            >
              {labelHand === 'RHB' ? 'OFF SIDE' : 'LEG SIDE'}
            </text>

            <rect
              x={cx - boundaryRadius * 0.45 - 72}
              y={10}
              width={72}
              height={18}
              rx={9}
              fill="rgba(56, 189, 248, 0.14)"
              stroke="rgba(56, 189, 248, 0.35)"
            />
            <text
              x={cx - boundaryRadius * 0.45 - 36}
              y={22}
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="0.08em"
            >
              {labelHand === 'RHB' ? 'LEG SIDE' : 'OFF SIDE'}
            </text>

            <text
              x={cx}
              y={21}
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="0.05em"
            >
              BOWLER END
            </text>
            <text
              x={cx}
              y={size - 10}
              textAnchor="middle"
              fill="#cbd5e1"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="0.05em"
            >
              BATTER END ({labelHand} STANCE)
            </text>
          </>
        )}

        {/* Field Zone Guides radiating from Striker Crease */}
        {FIELD_ZONES.map((zone) => {
          const deg = getZoneAngleDeg(zone, labelHand);
          const rad = ((deg - 90) * Math.PI) / 180;
          const dx = Math.cos(rad);
          const dy = Math.sin(rad);
          const bDist = rayDistanceToCircle(
            cx,
            cy,
            boundaryRadius,
            cx,
            batterCreaseY,
            dx,
            dy,
          );
          const x2 = cx + dx * bDist;
          const y2 = batterCreaseY + dy * bDist;
          const lx = cx + dx * (bDist + (compact ? 18 : 29));
          const ly = batterCreaseY + dy * (bDist + (compact ? 18 : 29));

          return (
            <g key={zone}>
              <line
                x1={cx}
                y1={batterCreaseY}
                x2={x2}
                y2={y2}
                stroke="rgba(148, 163, 184, 0.12)"
                strokeWidth="1"
              />
              {!compact && zone !== 'Straight' && (
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#94a3b8"
                  fontSize="9.5"
                  fontWeight="600"
                >
                  {zone}
                </text>
              )}
            </g>
          );
        })}

        {/* 22-Yard Pitch Strip */}
        <rect
          x={cx - pitchWidth / 2}
          y={pitchTopY}
          width={pitchWidth}
          height={pitchBottomY - pitchTopY}
          rx="3"
          fill="#2d394b"
          stroke="rgba(226, 232, 240, 0.42)"
          strokeWidth="1.1"
        />
        {/* Worn center strip */}
        <rect
          x={cx - 4}
          y={topCreaseY}
          width={8}
          height={batterCreaseY - topCreaseY}
          fill="rgba(148, 163, 184, 0.14)"
        />

        {/* Bowling, Popping & Return Creases */}
        {/* Top (Bowler) End */}
        <line
          x1={cx - pitchWidth / 2 - 4}
          y1={pitchTopY + 3}
          x2={cx + pitchWidth / 2 + 4}
          y2={pitchTopY + 3}
          stroke="rgba(248, 250, 252, 0.55)"
          strokeWidth="0.9"
        />
        <line
          x1={cx - pitchWidth / 2 - 4}
          y1={topCreaseY}
          x2={cx + pitchWidth / 2 + 4}
          y2={topCreaseY}
          stroke="rgba(248, 250, 252, 0.72)"
          strokeWidth="1.1"
        />
        {/* Bottom (Batter) End */}
        <line
          x1={cx - pitchWidth / 2 - 4}
          y1={batterCreaseY}
          x2={cx + pitchWidth / 2 + 4}
          y2={batterCreaseY}
          stroke="rgba(248, 250, 252, 0.85)"
          strokeWidth="1.2"
        />
        <line
          x1={cx - pitchWidth / 2 - 4}
          y1={pitchBottomY - 3}
          x2={cx + pitchWidth / 2 + 4}
          y2={pitchBottomY - 3}
          stroke="rgba(248, 250, 252, 0.55)"
          strokeWidth="0.9"
        />
        {/* Return creases */}
        <line
          x1={cx - pitchWidth / 2}
          y1={batterCreaseY - 4}
          x2={cx - pitchWidth / 2}
          y2={pitchBottomY}
          stroke="rgba(248, 250, 252, 0.6)"
          strokeWidth="1"
        />
        <line
          x1={cx + pitchWidth / 2}
          y1={batterCreaseY - 4}
          x2={cx + pitchWidth / 2}
          y2={pitchBottomY}
          stroke="rgba(248, 250, 252, 0.6)"
          strokeWidth="1"
        />

        {/* 3 Stumps at Bowler & Batter Ends */}
        {[-3, 0, 3].map((dx) => (
          <g key={`stumps-${dx}`}>
            <circle cx={cx + dx} cy={pitchTopY + 3} r="1.1" fill="#f59e0b" />
            <circle cx={cx + dx} cy={pitchBottomY - 3} r="1.1" fill="#f59e0b" />
          </g>
        ))}

        {/* Shot Trajectories */}
        {sortedShots.map((shot) => {
          const contactNorm =
            shot.batContactCoordinates ?? getBatContactNorm(shot.batterHand);
          const contactX = cx + contactNorm.xNorm * boundaryRadius;
          const contactY = cy + contactNorm.yNorm * boundaryRadius;
          const endX = cx + shot.landingCoordinates.xNorm * boundaryRadius;
          const endY = cy + shot.landingCoordinates.yNorm * boundaryRadius;
          const color = OUTCOME_COLOR[shot.outcome];
          const isSelected = selectedShot?.id === shot.id;

          const baseOutcomeFactor =
            shot.outcome === '0'
              ? 0.45
              : shot.outcome === '1' || shot.outcome === '2' || shot.outcome === '3'
                ? 0.8
                : 1.0;

          // Fade unselected trajectories when a delivery is selected
          const effectiveOpacity = selectedShot
            ? isSelected
              ? 1
              : Math.max(0.08, trajectoryOpacity * 0.24)
            : Math.min(1, trajectoryOpacity * baseOutcomeFactor);

          return (
            <g
              key={shot.id}
              style={{ cursor: onSelectShot ? 'pointer' : 'default' }}
              onClick={() => onSelectShot?.(shot)}
            >
              {isSelected && (
                <line
                  x1={contactX}
                  y1={contactY}
                  x2={endX}
                  y2={endY}
                  stroke="#ffffff"
                  strokeWidth={6}
                  strokeLinecap="round"
                  opacity={0.28}
                />
              )}

              <line
                x1={contactX}
                y1={contactY}
                x2={endX}
                y2={endY}
                stroke={color}
                strokeWidth={
                  isSelected
                    ? 3.2
                    : shot.outcome === '6' || shot.outcome === '4'
                      ? 2.0
                      : shot.outcome === '0'
                        ? 1.0
                        : 1.4
                }
                strokeDasharray={
                  shot.outcome === '0' || shot.outcome === 'W' ? '3 3' : undefined
                }
                strokeLinecap="round"
                opacity={effectiveOpacity}
              />

              {shot.outcome === 'W' ? (
                <g
                  transform={`translate(${endX}, ${endY})`}
                  opacity={effectiveOpacity}
                >
                  <circle
                    r={isSelected ? 7.8 : 5.8}
                    fill="#ef4444"
                    stroke={isSelected ? '#ffffff' : '#06121b'}
                    strokeWidth={isSelected ? 1.5 : 1}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ffffff"
                    fontSize="7.5"
                    fontWeight="800"
                  >
                    W
                  </text>
                </g>
              ) : shot.outcome === '6' ? (
                <g
                  transform={`translate(${endX}, ${endY})`}
                  opacity={effectiveOpacity}
                >
                  <circle
                    r={isSelected ? 7.8 : 5.8}
                    fill="#f59e0b"
                    stroke={isSelected ? '#ffffff' : '#06121b'}
                    strokeWidth={isSelected ? 1.5 : 1}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#04101a"
                    fontSize="7.5"
                    fontWeight="800"
                  >
                    6
                  </text>
                </g>
              ) : (
                <circle
                  cx={endX}
                  cy={endY}
                  r={
                    isSelected
                      ? 5.2
                      : shot.outcome === '4'
                        ? 3.6
                        : shot.outcome === '0'
                          ? 1.8
                          : 2.5
                  }
                  fill={color}
                  stroke={isSelected ? '#ffffff' : '#06121b'}
                  strokeWidth={isSelected ? 1.4 : 0.7}
                  opacity={effectiveOpacity}
                />
              )}
            </g>
          );
        })}

        {/* Delivery Bounce & Bat Contact for Selected Shot (drawn on top) */}
        {selectedShot && (() => {
          const pitchSpan = batterCreaseY - topCreaseY;
          const pitchX = cx + selectedShot.pitchCoordinates.xNorm * (pitchWidth * 0.42);
          const pitchY = topCreaseY + selectedShot.pitchCoordinates.yNorm * pitchSpan;
          const contactNorm = selectedShot.batContactCoordinates;
          const contactX = contactNorm
            ? cx + contactNorm.xNorm * boundaryRadius
            : cx;
          const contactY = batterCreaseY;

          return (
            <g pointerEvents="none">
              <line
                x1={cx}
                y1={topCreaseY}
                x2={pitchX}
                y2={pitchY}
                stroke="rgba(248, 250, 252, 0.85)"
                strokeWidth="1.5"
                strokeDasharray="3 2"
              />
              <line
                x1={pitchX}
                y1={pitchY}
                x2={contactX}
                y2={contactY}
                stroke="#38bdf8"
                strokeWidth="1.7"
                strokeDasharray="2 2"
              />
              <circle
                cx={pitchX}
                cy={pitchY}
                r={compact ? 3.5 : 4.4}
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth="1.2"
              />
              {contactNorm && (
                <circle
                  cx={contactX}
                  cy={contactY}
                  r={compact ? 3.2 : 4}
                  fill="#14b8a6"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                />
              )}
            </g>
          );
        })()}

        {/* Batter Stance Position (Helmet + Bat Marker) */}
        <g pointerEvents="none">
          <circle
            cx={cx + stanceOffset}
            cy={batterCreaseY + 2}
            r={compact ? 3.2 : 4.2}
            fill="#f8fafc"
            stroke="#06121b"
            strokeWidth="1"
          />
          <line
            x1={cx + stanceOffset}
            y1={batterCreaseY + 2}
            x2={cx + (labelHand === 'RHB' ? -2 : 2)}
            y2={batterCreaseY}
            stroke="#f59e0b"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      </svg>

      <div className="mc-wagon-legend">
        <span className="mc-legend-item">
          <i style={{ background: '#64748b' }} /> Dot / Missed
        </span>
        <span className="mc-legend-item">
          <i style={{ background: '#94a3b8' }} /> 1s
        </span>
        <span className="mc-legend-item">
          <i style={{ background: '#38bdf8' }} /> 2s / 3s
        </span>
        <span className="mc-legend-item">
          <i style={{ background: '#10b981' }} /> 4s (Boundary)
        </span>
        <span className="mc-legend-item">
          <i style={{ background: '#f59e0b' }} /> 6s (Over Rope)
        </span>
        <span className="mc-legend-item">
          <i style={{ background: '#ef4444' }} /> Wicket
        </span>
      </div>
    </div>
  );
}

interface ShotMapTabProps {
  centreData: MatchCentreData;
  teamsById: Record<string, Team>;
}

type OutcomeFilter = 'all' | '6' | '4' | '1-3' | '0' | 'W';

export function ShotMapTab({ centreData, teamsById }: ShotMapTabProps) {
  const inningsList = centreData.inningsDetails;
  const defaultInnings =
    inningsList.find((inn) => inn.isBatting) ??
    inningsList[inningsList.length - 1];

  const [selectedInningsId, setSelectedInningsId] = useState<string>(
    defaultInnings?.id ?? '',
  );
  const [selectedBatterId, setSelectedBatterId] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<ShotMapViewMode>('complete');
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('all');
  const [shotTypeFilter, setShotTypeFilter] = useState<'ALL' | ShotType>('ALL');
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [trajectoryOpacity, setTrajectoryOpacity] = useState<number>(0.85);

  const activeInnings =
    inningsList.find((inn) => inn.id === selectedInningsId) ??
    defaultInnings ??
    inningsList[0];

  const inningsShots = useMemo(() => {
    if (!activeInnings) return [];
    return centreData.shotMapEvents
      .filter((shot) => shot.inningsId === activeInnings.id)
      .sort(
        (a, b) =>
          a.overNumber - b.overNumber || a.ballInOver - b.ballInOver,
      );
  }, [activeInnings, centreData.shotMapEvents]);

  const selectedBatter = useMemo(() => {
    if (!activeInnings || selectedBatterId === 'ALL') return null;
    return activeInnings.batters.find((b) => b.id === selectedBatterId) ?? null;
  }, [activeInnings, selectedBatterId]);

  const batterScopedShots = useMemo(() => {
    if (selectedBatterId === 'ALL') return inningsShots;
    return inningsShots.filter((shot) => shot.batterId === selectedBatterId);
  }, [inningsShots, selectedBatterId]);

  const availableShotTypes = useMemo(() => {
    const types = new Set<ShotType>();
    batterScopedShots.forEach((s) => types.add(s.shotType));
    return Array.from(types);
  }, [batterScopedShots]);

  const filteredShots = useMemo(() => {
    return batterScopedShots.filter((shot) => {
      if (viewMode === 'boundary' && shot.outcome !== '4' && shot.outcome !== '6') {
        return false;
      }
      const matchesOutcome =
        outcomeFilter === 'all' ||
        (outcomeFilter === '6' && shot.outcome === '6') ||
        (outcomeFilter === '4' && shot.outcome === '4') ||
        (outcomeFilter === '1-3' &&
          (shot.outcome === '1' || shot.outcome === '2' || shot.outcome === '3')) ||
        (outcomeFilter === '0' && shot.outcome === '0') ||
        (outcomeFilter === 'W' && shot.outcome === 'W');
      const matchesShotType =
        shotTypeFilter === 'ALL' || shot.shotType === shotTypeFilter;
      return matchesOutcome && matchesShotType;
    });
  }, [batterScopedShots, viewMode, outcomeFilter, shotTypeFilter]);

  const activeShotIndex = useMemo(() => {
    if (filteredShots.length === 0) return -1;
    if (selectedShotId) {
      const exactIdx = filteredShots.findIndex((s) => s.id === selectedShotId);
      if (exactIdx >= 0) return exactIdx;
    }
    if (viewMode === 'individual') {
      return 0;
    }
    return -1;
  }, [filteredShots, selectedShotId, viewMode]);

  const activeShot =
    activeShotIndex >= 0 ? filteredShots[activeShotIndex] : null;

  const displayedOnMap = useMemo(() => {
    if (viewMode === 'individual') {
      return activeShot ? [activeShot] : [];
    }
    return filteredShots;
  }, [viewMode, activeShot, filteredShots]);

  const perspectiveHand: BattingHand | 'MIXED' = useMemo(() => {
    if (activeShot && viewMode === 'individual') return activeShot.batterHand;
    if (selectedBatter) return selectedBatter.battingHand;
    const hands = new Set(displayedOnMap.map((s) => s.batterHand));
    if (hands.size === 1) {
      return displayedOnMap[0]?.batterHand ?? 'RHB';
    }
    return 'MIXED';
  }, [activeShot, viewMode, selectedBatter, displayedOnMap]);

  const statsSummary = useMemo(() => {
    if (selectedBatter) {
      return {
        label: `#${selectedBatter.battingPosition} ${selectedBatter.name} (${selectedBatter.playerRole})`,
        runs: selectedBatter.runs,
        balls: selectedBatter.balls,
        fours: selectedBatter.fours,
        sixes: selectedBatter.sixes,
        strikeRate: selectedBatter.strikeRate,
        totalDeliveries: batterScopedShots.length,
        plottedCount: displayedOnMap.length,
      };
    }

    if (!activeInnings) return null;

    const totalBatterRuns = activeInnings.batters.reduce((s, b) => s + b.runs, 0);
    const totalBalls = activeInnings.batters.reduce((s, b) => s + b.balls, 0);
    const totalFours = activeInnings.batters.reduce((s, b) => s + b.fours, 0);
    const totalSixes = activeInnings.batters.reduce((s, b) => s + b.sixes, 0);
    const sr = totalBalls > 0 ? ((totalBatterRuns / totalBalls) * 100).toFixed(1) : '0.0';

    return {
      label: `${activeInnings.label} · All Batters (Runs off Bat)`,
      runs: totalBatterRuns,
      balls: totalBalls,
      fours: totalFours,
      sixes: totalSixes,
      strikeRate: sr,
      totalDeliveries: batterScopedShots.length,
      plottedCount: displayedOnMap.length,
    };
  }, [selectedBatter, activeInnings, batterScopedShots.length, displayedOnMap.length]);

  const zoneTotals = useMemo(() => {
    const map: Record<string, { runs: number; count: number }> = {};
    filteredShots.forEach((shot) => {
      const prev = map[shot.zone] ?? { runs: 0, count: 0 };
      map[shot.zone] = {
        runs: prev.runs + shot.runsOffBat,
        count: prev.count + 1,
      };
    });
    return Object.entries(map).sort((a, b) => b[1].runs - a[1].runs);
  }, [filteredShots]);

  if (!activeInnings) {
    return (
      <div className="empty-state">
        <p>Shot Map tracking will activate once the innings begins.</p>
      </div>
    );
  }

  const stepShot = (delta: number) => {
    if (filteredShots.length === 0) return;
    const baseIdx = activeShotIndex >= 0 ? activeShotIndex : 0;
    const nextIdx =
      (baseIdx + delta + filteredShots.length) % filteredShots.length;
    setSelectedShotId(filteredShots[nextIdx].id);
  };

  return (
    <div className="mc-tab-stack">
      {/* Innings Selector, Viewing Modes, Batter Selector & Filters */}
      <div className="mc-panel" style={{ gap: 13 }}>
        <div className="mc-filter-toolbar">
          <div className="filter-pills">
            {inningsList.map((inn) => {
              const team = teamsById[inn.battingTeamId];
              return (
                <button
                  key={inn.id}
                  type="button"
                  className={`filter-pill ${inn.id === activeInnings.id ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedInningsId(inn.id);
                    setSelectedBatterId('ALL');
                    setShotTypeFilter('ALL');
                    setSelectedShotId(null);
                  }}
                >
                  {team?.shortName ?? inn.battingTeamId.toUpperCase()} ({inn.runs}/
                  {inn.wickets})
                </button>
              );
            })}
          </div>

          <span className="mc-sim-pill">
            <ShieldAlert size={12} />
            <span>Simulated Tracking Coordinates · Scorecard Reconciled</span>
          </span>
        </div>

        {/* 3 Viewing Modes */}
        <div className="mc-filter-toolbar">
          <div className="mc-mode-toggle" role="group" aria-label="Shot Map viewing mode">
            {(
              [
                ['complete', 'Complete Shot Map'],
                ['boundary', 'Boundary Map (4s & 6s)'],
                ['individual', 'Individual Delivery'],
              ] as const
            ).map(([modeId, label]) => (
              <button
                key={modeId}
                type="button"
                className={`mc-mode-btn ${viewMode === modeId ? 'active' : ''}`}
                onClick={() => {
                  setViewMode(modeId);
                  if (modeId === 'individual' && !selectedShotId && filteredShots[0]) {
                    setSelectedShotId(filteredShots[0].id);
                  }
                }}
                aria-pressed={viewMode === modeId}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Zoom & Opacity Controls */}
          <div className="mc-map-controls">
            <div className="mc-zoom-group" role="group" aria-label="Zoom controls">
              <button
                type="button"
                className="mc-ctrl-btn"
                onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.25).toFixed(2))))}
                aria-label="Zoom out"
                title="Zoom out"
              >
                <ZoomOut size={14} />
              </button>
              <span className="mc-zoom-readout tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                className="mc-ctrl-btn"
                onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
                aria-label="Zoom in"
                title="Zoom in"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                className="mc-ctrl-btn"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
                title="Reset zoom"
              >
                <RotateCcw size={13} />
              </button>
            </div>

            {viewMode !== 'individual' && (
              <label className="mc-opacity-control">
                <Eye size={13} color="#94a3b8" />
                <span>Opacity</span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  value={Math.round(trajectoryOpacity * 100)}
                  onChange={(e) => setTrajectoryOpacity(Number(e.target.value) / 100)}
                  aria-label="Adjust trajectory opacity"
                />
                <span className="tabular-nums">{Math.round(trajectoryOpacity * 100)}%</span>
              </label>
            )}
          </div>
        </div>

        {/* Dynamic Individual Batter Selector */}
        <div>
          <div className="modal-meta-label" style={{ marginBottom: 7 }}>
            Select Batter (All {activeInnings.batters.length} batters in this innings)
          </div>
          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${selectedBatterId === 'ALL' ? 'active' : ''}`}
              onClick={() => {
                setSelectedBatterId('ALL');
                setShotTypeFilter('ALL');
                setSelectedShotId(null);
              }}
            >
              All Batters ({inningsShots.length} balls)
            </button>
            {activeInnings.batters.map((batter) => (
              <button
                key={batter.id}
                type="button"
                className={`filter-pill ${selectedBatterId === batter.id ? 'active' : ''}`}
                onClick={() => {
                  setSelectedBatterId(batter.id);
                  setShotTypeFilter('ALL');
                  setSelectedShotId(null);
                }}
              >
                #{batter.battingPosition} {batter.name} ({batter.battingHand}) ·{' '}
                {batter.runs}
                {!batter.isOut ? '*' : ''} ({batter.balls}b)
              </button>
            ))}
          </div>
        </div>

        {/* Outcome & Shot Type Filters */}
        <div className="mc-filter-toolbar">
          <div className="filter-pills">
            {(
              [
                ['all', 'All Outcomes'],
                ['6', 'Sixes (6)'],
                ['4', 'Fours (4)'],
                ['1-3', '1s, 2s & 3s'],
                ['0', 'Dots (0)'],
                ['W', 'Wickets'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`filter-pill ${outcomeFilter === id ? 'active' : ''}`}
                onClick={() => {
                  setOutcomeFilter(id);
                  setSelectedShotId(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mc-shot-type-select-wrap">
            <label htmlFor="shot-type-filter" className="modal-meta-label">
              Shot Type:
            </label>
            <select
              id="shot-type-filter"
              className="mc-select"
              value={shotTypeFilter}
              onChange={(e) => {
                setShotTypeFilter(e.target.value as 'ALL' | ShotType);
                setSelectedShotId(null);
              }}
            >
              <option value="ALL">All Shot Types</option>
              {availableShotTypes.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Individual Batter / Selection Reconciled Summary */}
      {statsSummary && (
        <div className="mc-batter-stats-bar">
          <div className="mc-batter-stats-title">
            <strong>{statsSummary.label}</strong>
          </div>
          <div className="mc-batter-stats-metrics tabular-nums">
            <div className="mc-stat-tile">
              <span>Runs</span>
              <strong>{statsSummary.runs}</strong>
            </div>
            <div className="mc-stat-tile">
              <span>Balls</span>
              <strong>{statsSummary.balls}</strong>
            </div>
            <div className="mc-stat-tile">
              <span>4s</span>
              <strong>{statsSummary.fours}</strong>
            </div>
            <div className="mc-stat-tile">
              <span>6s</span>
              <strong>{statsSummary.sixes}</strong>
            </div>
            <div className="mc-stat-tile">
              <span>SR</span>
              <strong>{statsSummary.strikeRate}</strong>
            </div>
            <div className="mc-stat-tile highlight">
              <span>Plotted</span>
              <strong>
                {statsSummary.plottedCount} / {statsSummary.totalDeliveries}
              </strong>
            </div>
          </div>
        </div>
      )}

      <div className="mc-wagon-layout">
        <div className="mc-panel" style={{ alignItems: 'center' }}>
          <div className="mc-panel-head" style={{ width: '100%' }}>
            <div>
              <h3 className="mc-panel-title">
                {selectedBatter
                  ? `${selectedBatter.name} — ${
                      viewMode === 'boundary'
                        ? 'Boundary Map'
                        : viewMode === 'individual'
                          ? 'Individual Delivery'
                          : 'Complete Shot Map'
                    }`
                  : `${
                      viewMode === 'boundary'
                        ? 'Boundary Map'
                        : viewMode === 'individual'
                          ? 'Individual Delivery'
                          : 'Shot Map'
                    } · ${activeInnings.label}`}
              </h3>
              <p className="mc-panel-sub">
                {perspectiveHand === 'MIXED'
                  ? `Mixed RHB & LHB deliveries plotted per batter handedness · ${displayedOnMap.length} visible`
                  : `Batter perspective (${perspectiveHand}) · ${displayedOnMap.length} visible of ${filteredShots.length} matching`}
              </p>
            </div>

            {selectedShotId && viewMode !== 'individual' && (
              <button
                type="button"
                className="btn-secondary"
                style={{ height: 30, fontSize: 12 }}
                onClick={() => setSelectedShotId(null)}
              >
                Clear Selection
              </button>
            )}
          </div>

          <ShotMapGraphic
            shots={displayedOnMap}
            perspectiveHand={perspectiveHand}
            selectedShotId={activeShot?.id ?? null}
            onSelectShot={(shot) => setSelectedShotId(shot.id)}
            zoom={zoom}
            trajectoryOpacity={trajectoryOpacity}
          />
        </div>

        <div className="mc-overview-side">
          <div className="mc-panel">
            <div className="mc-panel-head">
              <div>
                <h3 className="mc-panel-title">
                  {activeShot
                    ? `Over ${activeShot.overBallLabel} · Delivery`
                    : 'Delivery Inspector'}
                </h3>
                <p className="mc-panel-sub tabular-nums">
                  {activeShot
                    ? `Plotted #${activeShotIndex + 1} of ${filteredShots.length} (chronological)`
                    : `${filteredShots.length} chronological deliveries available`}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="nav-icon-btn"
                  style={{ width: 30, height: 30 }}
                  onClick={() => stepShot(-1)}
                  aria-label="Previous chronological delivery"
                  disabled={filteredShots.length === 0}
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="nav-icon-btn"
                  style={{ width: 30, height: 30 }}
                  onClick={() => stepShot(1)}
                  aria-label="Next chronological delivery"
                  disabled={filteredShots.length === 0}
                >
                  <ChevronRight size={15} />
                </button>
                {activeShot && (
                  <span className={`mc-ball-pill outcome-${activeShot.outcome}`}>
                    {activeShot.outcome}
                  </span>
                )}
              </div>
            </div>

            {activeShot ? (
              <div className="mc-shot-detail-box">
                <div className="mc-mini-row">
                  <span className="mc-mini-label">Batter</span>
                  <span className="mc-mini-name">
                    {activeShot.batterName} ({activeShot.batterHand})
                  </span>
                </div>
                <div className="mc-mini-row">
                  <span className="mc-mini-label">Bowler</span>
                  <span className="mc-mini-name">{activeShot.bowlerName}</span>
                </div>
                <div className="mc-mini-row">
                  <span className="mc-mini-label">Shot Type</span>
                  <span className="mc-mini-stat">{activeShot.shotType}</span>
                </div>
                <div className="mc-mini-row">
                  <span className="mc-mini-label">Runs (Bat / Total)</span>
                  <span className="mc-mini-stat tabular-nums">
                    {activeShot.runsOffBat} / {activeShot.totalDeliveryRuns}
                  </span>
                </div>
                <div className="mc-mini-row">
                  <span className="mc-mini-label">Delivery Pitch</span>
                  <span className="mc-mini-stat">
                    {activeShot.pitchLength} · {activeShot.pitchLine}
                  </span>
                </div>
                <div className="mc-mini-row">
                  <span className="mc-mini-label">Field Zone &amp; Direction</span>
                  <span className="mc-mini-stat tabular-nums">
                    {activeShot.zone} ({activeShot.shotDirectionDeg}°)
                  </span>
                </div>
                <p className="mc-body-text" style={{ marginTop: 4 }}>
                  {activeShot.shotDescription}
                </p>
                {activeShot.isSimulatedTrajectory && (
                  <span className="mc-panel-sub">
                    Simulated pitch, contact &amp; landing coordinates reconciled with scorecard totals (live tracking feed unavailable).
                  </span>
                )}
              </div>
            ) : (
              <div className="mc-shot-detail-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)', fontWeight: 600, fontSize: 13 }}>
                  <Crosshair size={15} color="#14b8a6" />
                  <span>Select a trajectory or use arrows</span>
                </div>
                <p className="mc-panel-sub">
                  Click any trajectory on the Shot Map or press the Next arrow above to inspect pitch bounce, bat contact, and landing zone while dimming other lines.
                </p>
                {filteredShots.length > 0 && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ height: 32, alignSelf: 'flex-start' }}
                    onClick={() => setSelectedShotId(filteredShots[0].id)}
                  >
                    Inspect First Delivery (Over {filteredShots[0].overBallLabel})
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mc-panel">
            <h3 className="mc-panel-title">Fielding Zone Breakdown</h3>
            <p className="mc-panel-sub">
              Runs and deliveries across {filteredShots.length} matching records
            </p>

            {zoneTotals.length === 0 ? (
              <div className="empty-state">
                <p>No deliveries match this filter combination.</p>
              </div>
            ) : (
              <div className="mc-zone-list">
                {zoneTotals.map(([zone, stat]) => (
                  <div key={zone} className="mc-zone-row">
                    <span>{zone}</span>
                    <span className="tabular-nums">
                      <strong>{stat.runs} runs</strong> · {stat.count} ball
                      {stat.count === 1 ? '' : 's'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
