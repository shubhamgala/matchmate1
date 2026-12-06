import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  Info,
  Layers,
  Moon,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useDeliveryPlayback } from '../../hooks/useDeliveryPlayback';
import { useReplayStadiumAudio } from '../../hooks/useReplayStadiumAudio';
import {
  buildDemoReplaySequence,
  buildReplayOverGroups,
} from '../../services/deliveryPlaybackEngine';
import type {
  DemoDeliveryEvent,
  Match,
  MatchCentreData,
  PlaybackOutcome,
  PlaybackSpeed,
  Team,
} from '../../types/cricket';
import type { CameraPresetId, StadiumLightingMode } from './CricketPitchScene3D';

const LazyCricketPitchScene3D = lazy(() => import('./CricketPitchScene3D'));

export interface CricketPlaybackTheatreProps {
  match: Match;
  centreData?: MatchCentreData;
  teamsById: Record<string, Team>;
  isActiveTab?: boolean;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.75, 1, 1.5];

const CAMERA_OPTIONS: { id: CameraPresetId; label: string }[] = [
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'side', label: 'Side' },
  { id: 'aerial', label: 'Aerial' },
];

const OUTCOME_DISPLAY_MAP: Record<PlaybackOutcome, { label: string; cssOutcome: string }> = {
  dot: { label: 'DOT BALL (0)', cssOutcome: '0' },
  '1': { label: '1 RUN', cssOutcome: '1' },
  '2': { label: '2 RUNS', cssOutcome: '2' },
  '3': { label: '3 RUNS', cssOutcome: '3' },
  '4': { label: 'FOUR (4)', cssOutcome: '4' },
  '6': { label: 'SIX (6)', cssOutcome: '6' },
  wicket: { label: 'WICKET (W)', cssOutcome: 'W' },
  wide: { label: 'WIDE (1 WD)', cssOutcome: 'WD' },
  'no-ball': { label: 'NO-BALL (NB)', cssOutcome: 'NB' },
  'leg-bye': { label: 'LEG-BYE (LB)', cssOutcome: 'LB' },
};

function getShortOutcomePill(del: DemoDeliveryEvent): { text: string; cssOutcome: string } {
  switch (del.outcome) {
    case 'dot':
      return { text: '0', cssOutcome: '0' };
    case 'wicket':
      return { text: 'W', cssOutcome: 'W' };
    case 'wide':
      return { text: del.totalDeliveryRuns > 1 ? `${del.totalDeliveryRuns}WD` : 'WD', cssOutcome: 'WD' };
    case 'no-ball':
      return { text: del.totalDeliveryRuns > 1 ? `${del.totalDeliveryRuns}NB` : 'NB', cssOutcome: 'NB' };
    case 'leg-bye':
      return { text: `${del.totalDeliveryRuns}LB`, cssOutcome: 'LB' };
    default:
      return { text: del.outcome, cssOutcome: del.outcome };
  }
}

export function CricketPlaybackTheatre({
  match,
  centreData,
  teamsById,
  isActiveTab = true,
}: CricketPlaybackTheatreProps) {
  const playableInnings = useMemo(() => {
    if (!centreData) return [];
    return centreData.inningsDetails;
  }, [centreData]);

  const defaultInningsId = useMemo(() => {
    const active = playableInnings.find((inn) => inn.isBatting);
    return active?.id ?? playableInnings[playableInnings.length - 1]?.id;
  }, [playableInnings]);

  const [selectedInningsId, setSelectedInningsId] = useState<string | undefined>(
    defaultInningsId,
  );
  const [cameraAngle, setCameraAngle] = useState<CameraPresetId>('broadcast');
  const [prefer2DFallback, setPrefer2DFallback] = useState<boolean>(false);
  const [lightingMode, setLightingMode] = useState<StadiumLightingMode>(() =>
    match.format === 'TEST' ? 'day' : 'night',
  );

  useEffect(() => {
    setSelectedInningsId(defaultInningsId);
    setLightingMode(match.format === 'TEST' ? 'day' : 'night');
  }, [match.id, match.format, defaultInningsId]);

  const sequence = useMemo(
    () =>
      buildDemoReplaySequence(
        match,
        centreData,
        teamsById,
        selectedInningsId ? { inningsId: selectedInningsId } : undefined,
      ),
    [match, centreData, teamsById, selectedInningsId],
  );

  const overGroups = useMemo(
    () => buildReplayOverGroups(sequence, centreData),
    [sequence, centreData],
  );

  const [selectedOverNumber, setSelectedOverNumber] = useState<number | null>(() =>
    overGroups[0]?.overNumber ?? null,
  );

  // Reset selected over cleanly whenever match or innings changes
  useEffect(() => {
    setSelectedOverNumber(overGroups[0]?.overNumber ?? null);
  }, [sequence.matchId, sequence.inningsId, overGroups]);

  const activeOverIndex = useMemo(() => {
    if (overGroups.length === 0) return -1;
    if (selectedOverNumber !== null) {
      const idx = overGroups.findIndex((g) => g.overNumber === selectedOverNumber);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [overGroups, selectedOverNumber]);

  const activeOver = activeOverIndex >= 0 ? overGroups[activeOverIndex] : null;
  const nextOver =
    activeOverIndex >= 0 && activeOverIndex < overGroups.length - 1
      ? overGroups[activeOverIndex + 1]
      : null;

  const activeRange = useMemo(
    () =>
      activeOver
        ? { startIndex: activeOver.startIndex, endIndex: activeOver.endIndex }
        : undefined,
    [activeOver],
  );

  const playback = useDeliveryPlayback({
    sequence,
    activeRange,
    autoAdvance: true,
  });

  // Pause RAF playback cleanly whenever tab becomes inactive or page loses visibility
  useEffect(() => {
    if (!isActiveTab && playback.isPlaying) {
      playback.pause();
    }
  }, [isActiveTab, playback]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && playback.isPlaying) {
        playback.pause();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
  return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [playback]);

  const snap = playback.currentSnapshot;
  const activeDelivery = playback.currentDelivery;
  const battingTeam = teamsById[snap.battingTeamId];
  const bowlingTeam = teamsById[snap.bowlingTeamId];
  const battingCode = battingTeam?.shortName ?? snap.battingTeamId.toUpperCase();
  const bowlingCode = bowlingTeam?.shortName ?? snap.bowlingTeamId.toUpperCase();

  const isPreview = sequence.sourceKind === 'upcoming-preview';
  const isHybridReplay = sequence.sourceKind === 'hybrid-replay';
  const isSyntheticShowcase = sequence.sourceKind === 'synthetic-showcase';
  const isSyntheticOrHybrid = isSyntheticShowcase || isHybridReplay;
  const outcomeMeta = activeDelivery ? OUTCOME_DISPLAY_MAP[activeDelivery.outcome] : null;

  const activePositionInOver =
    activeOver && playback.selectedIndex >= activeOver.startIndex
      ? playback.selectedIndex - activeOver.startIndex + 1
      : 0;

  const unavailableOversNote = useMemo(() => {
    if (overGroups.length === 0) return null;
    const firstOver = overGroups[0].overNumber;
    const lastOver = overGroups[overGroups.length - 1].overNumber;
    if (!isSyntheticOrHybrid && firstOver > 1) {
      return `Overs 1–${firstOver - 1} unavailable in sample dataset · Available: Over${
        overGroups.length === 1 ? '' : 's'
      } ${firstOver}${lastOver > firstOver ? `–${lastOver}` : ''}`;
    }
    if (isHybridReplay) {
      return `Hybrid Full Innings · ${sequence.authoredDeliveryCount} Authored + ${sequence.syntheticDeliveryCount} Synthetic · NOT HISTORICAL BALL DATA`;
    }
    if (isSyntheticShowcase) {
      return `Synthetic Showcase Window · All ${overGroups.length} Overs (${sequence.syntheticDeliveryCount} balls · SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA)`;
    }
    return null;
  }, [
    overGroups,
    isSyntheticOrHybrid,
    isHybridReplay,
    isSyntheticShowcase,
    sequence.authoredDeliveryCount,
    sequence.syntheticDeliveryCount,
  ]);

  const isSimulatedSequence = sequence.limitations.length > 0;
  const replayAudio = useReplayStadiumAudio({
    matchId: match.id,
    isActiveTab,
    isPreview,
    isPlaying: playback.isPlaying,
    phase: playback.phase,
    activeDelivery,
    isLastDeliveryOfCompletedMatch:
      match.status === 'completed' &&
      playback.selectedIndex === sequence.deliveries.length - 1,
    isSimulatedSequence,
    strikerRuns: null,
  });

  return (
    <section
      className="pb-theatre"
      aria-label="Interactive 3D Cricket Ball-by-Ball Replay"
    >
      {/* Top Broadcast Status & Data Integrity Strip */}
      <div className="pb-topbar">
        <div className="pb-badges-group">
          <span
            className={`pb-source-badge ${
              isHybridReplay
                ? 'hybrid'
                : isSyntheticShowcase
                  ? 'showcase'
                  : isPreview
                    ? 'preview'
                    : 'authored'
            }`}
          >
            <Sparkles size={12} />
            <span>{sequence.badgeLabel}</span>
          </span>

          {sequence.isPartialOverWindow && !isSyntheticOrHybrid && (
            <span className="pb-window-chip">
              Partial Sample Window (Not Full Innings from 0.1)
            </span>
          )}

          {isSyntheticShowcase && (
            <span className="pb-synth-tag">
              SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA
            </span>
          )}

          <span className="pb-meta-note">{sequence.windowDescription}</span>
        </div>

        {/* Innings selector when multiple innings exist */}
        {playableInnings.length > 1 && match.status !== 'upcoming' && (
          <div className="filter-pills" role="group" aria-label="Select innings replay">
            {playableInnings.map((inn) => {
              const t = teamsById[inn.battingTeamId];
              const active = inn.id === (selectedInningsId ?? sequence.inningsId);
  return (
                <button
                  key={inn.id}
                  type="button"
                  className={`filter-pill ${active ? 'active' : ''}`}
                  onClick={() => {
                    playback.pause();
                    setSelectedInningsId(inn.id);
                  }}
                >
                  {t?.shortName ?? inn.battingTeamId.toUpperCase()} ({inn.runs}/{inn.wickets})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Synchronized Broadcast Scoreboard Header */}
      <div className="pb-scoreboard-bar" aria-live="polite">
        <div className="pb-score-primary">
          <div className="pb-score-matchup">
            <span className="pb-team-tag">{battingCode}</span>
            <span className="pb-vs-muted">vs {bowlingCode}</span>
          </div>

          {snap.teamRuns !== null && snap.teamWickets !== null ? (
            <div className="pb-score-digits tabular-nums">
              <strong>
                {snap.teamRuns}/{snap.teamWickets}
              </strong>
              <span className="pb-overs-pill">({snap.overs ?? '0.0'} ov)</span>
              {snap.currentRunRate && (
                <span className="pb-rate-chip">CRR {snap.currentRunRate}</span>
              )}
            </div>
          ) : (
            <div className="pb-score-digits">
              <strong>Pre-Match Preview</strong>
              <span className="pb-overs-pill">
                {match.displayDate} · {match.displayTime}
              </span>
            </div>
          )}

          {snap.target !== undefined && snap.targetRemaining !== null && (
            <div className="pb-chase-strip tabular-nums">
              <span>Target {snap.target}</span>
              <span>·</span>
              <span>Need {snap.targetRemaining}</span>
              {snap.requiredRunRate && (
                <>
                  <span>·</span>
                  <span>RRR {snap.requiredRunRate}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Crease Batters & Current Bowler Sync */}
        {!isPreview && (
          <div className="pb-crease-sync tabular-nums">
            {snap.striker && (
              <div className="pb-player-chip striker">
                <span className="pb-player-role">Striker *</span>
                <strong>{snap.striker.name}</strong>
                {snap.striker.runs !== null && snap.striker.balls !== null ? (
                  <span className="pb-player-stat">
                    {snap.striker.runs}* ({snap.striker.balls})
                  </span>
                ) : (
                  <span className="pb-player-stat window-only">
                    +{snap.striker.windowRuns} ({snap.striker.windowBalls}b) window
                  </span>
                )}
              </div>
            )}

            {snap.nonStriker && (
              <div className="pb-player-chip">
                <span className="pb-player-role">Non-Striker</span>
                <strong>{snap.nonStriker.name}</strong>
                {snap.nonStriker.runs !== null && snap.nonStriker.balls !== null ? (
                  <span className="pb-player-stat">
                    {snap.nonStriker.runs} ({snap.nonStriker.balls})
                  </span>
                ) : (
                  <span className="pb-player-stat window-only">
                    +{snap.nonStriker.windowRuns} ({snap.nonStriker.windowBalls}b) window
                  </span>
                )}
              </div>
            )}

            {snap.bowler && (
              <div className="pb-player-chip bowler">
                <span className="pb-player-role">Bowler</span>
                <strong>{snap.bowler.name}</strong>
                {snap.bowler.runs !== null && snap.bowler.overs !== null ? (
                  <span className="pb-player-stat">
                    {snap.bowler.wickets ?? 0}/{snap.bowler.runs} ({snap.bowler.overs} ov)
                  </span>
                ) : (
                  <span className="pb-player-stat window-only">
                    {snap.bowler.windowWickets}/{snap.bowler.windowRuns} ({snap.bowler.windowOvers} ov) window
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Step 1: Over Selector (hidden cleanly on Upcoming Preview) */}
      {!isPreview && overGroups.length > 0 && (
        <div className="pb-over-selector-panel" role="region" aria-label="Over selector">
          <div className="pb-over-selector-head">
            <div className="pb-over-title-wrap">
              <Layers size={14} color="#38bdf8" />
              <strong>Select Over</strong>
              <span className="pb-over-count-badge tabular-nums">
                {isSyntheticOrHybrid
                  ? `${overGroups.length} ${overGroups.length === 1 ? 'Over' : 'Overs'} · Full Innings`
                  : `${overGroups.length} Available`}
              </span>
            </div>
            {unavailableOversNote && (
              <span className="pb-unavailable-overs-note">{unavailableOversNote}</span>
            )}
          </div>

          <div className="pb-over-strip" role="group" aria-label="Available overs">
            {overGroups.map((group) => {
              const isSelectedOver = activeOver?.overNumber === group.overNumber;

              return (
                <button
                  key={`${group.inningsId}-over-${group.overNumber}`}
                  type="button"
                  className={`pb-over-card ${isSelectedOver ? 'active' : ''}`}
                  onClick={() => {
                    playback.pause();
                    setSelectedOverNumber(group.overNumber);
                  }}
                  aria-pressed={isSelectedOver}
                >
                  <div className="pb-over-card-top">
                    <strong className="tabular-nums">Over {group.overNumber}</strong>
                    <span className="pb-over-runs-chip tabular-nums">
                      {group.runsInOver}r{group.wicketsInOver > 0 ? ` · ${group.wicketsInOver}w` : ''}
                    </span>
                  </div>
                  <div className="pb-over-card-meta tabular-nums">
                    <span>
                      {group.totalCount} {group.totalCount === 1 ? 'ball' : 'balls'}
                      {group.hasWide || group.hasNoBall
                        ? ` (${group.legalCount} legal)`
                        : group.isPartialOver
                          ? ' · Partial'
                          : ''}
                    </span>
                    <div className="pb-over-card-foot">
                      <span className="pb-over-bowler-name">{group.bowlerName}</span>
                      <span className={`pb-over-src-pill ${group.overSource}`}>
                        {group.overSource === 'authored'
                          ? 'Authored'
                          : group.overSource === 'mixed'
                            ? 'Mixed'
                            : 'Synthetic'}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Broadcast Stage: Dominant 3D Pitch Scene + Camera Bar */}
      <div className="pb-stage-shell">
        <div className="pb-stage-toolbar">
          <div className="pb-camera-group" role="group" aria-label="Camera angle presets">
            <span className="pb-toolbar-label">
              <Camera size={13} />
              <span>Camera</span>
            </span>
            {CAMERA_OPTIONS.map((cam) => (
              <button
                key={cam.id}
                type="button"
                className={`mc-mode-btn ${cameraAngle === cam.id ? 'active' : ''}`}
                onClick={() => setCameraAngle(cam.id)}
                aria-pressed={cameraAngle === cam.id}
              >
                {cam.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="mc-mode-btn"
              onClick={() =>
                setLightingMode((prev) => (prev === 'night' ? 'day' : 'night'))
              }
              aria-label={`Switch stadium lighting (currently ${lightingMode})`}
            >
              {lightingMode === 'night' ? <Moon size={13} /> : <Sun size={13} />}
              <span>{lightingMode === 'night' ? 'Night Lights' : 'Daylight'}</span>
            </button>

            <button
              type="button"
              className={`mc-mode-btn ${prefer2DFallback ? 'active' : ''}`}
              onClick={() => setPrefer2DFallback((prev) => !prev)}
              aria-pressed={prefer2DFallback}
            >
              <Eye size={13} />
              <span>{prefer2DFallback ? '2D Pitch View' : '3D Stadium'}</span>
            </button>
          </div>
        </div>

        <Suspense
          fallback={
            <div className="pb-loading-stage" role="status">
              <div className="pb-loading-spinner" aria-hidden="true" />
              <span>Loading 3D Cricket Stadium &amp; Pitch Telemetry...</span>
            </div>
          }
        >
          <LazyCricketPitchScene3D
            delivery={activeDelivery}
            phase={playback.phase}
            speed={playback.speed}
            cameraAngle={cameraAngle}
            isPaused={!playback.isPlaying || !isActiveTab}
            ballProgress={playback.ballProgress}
            matchFormat={match.format}
            battingTeam={battingTeam}
            bowlingTeam={bowlingTeam}
            lightingMode={lightingMode}
            prefer2DFallback={prefer2DFallback}
            height={480}
          />
        </Suspense>

        {/* Phase 6.3 – 3D Replay Stadium Audio Control Panel */}
        {!isPreview && (
          <div
            className="live3d-audio-panel"
            role="region"
            aria-label="3D Replay Stadium Audio Controls"
          >
            <div className="live3d-audio-head">
              <div className="live3d-audio-title-row">
                {replayAudio.settings.muted ? (
                  <VolumeX size={14} />
                ) : (
                  <Volume2 size={14} />
                )}
                <strong>Replay Stadium Audio</strong>
              </div>
              <span className="live3d-audio-disclosure">
                {isSimulatedSequence
                  ? 'Simulated / sample replay — crowd reactions are grounded in replay outcomes, not historical recordings.'
                  : 'Crowd reactions synchronized with authored replay deliveries.'}
              </span>
            </div>

            <div className="live3d-audio-controls">
              {!replayAudio.isUnlocked ? (
                <button
                  type="button"
                  className="btn-primary live3d-audio-unlock-btn"
                  onClick={() => void replayAudio.unlockAudio()}
                >
                  <Volume2 size={14} />
                  <span>Enable Stadium Audio</span>
                </button>
              ) : (
                <button
                  type="button"
                  className={`mc-mode-btn ${replayAudio.settings.muted ? 'active' : ''}`}
                  onClick={() =>
                    replayAudio.setMuted(!replayAudio.settings.muted)
                  }
                  aria-pressed={replayAudio.settings.muted}
                >
                  {replayAudio.settings.muted ? (
                    <VolumeX size={13} />
                  ) : (
                    <Volume2 size={13} />
                  )}
                  <span>{replayAudio.settings.muted ? 'Muted' : 'Mute'}</span>
                </button>
              )}

              <label className="live3d-audio-slider">
                <span>Master</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={replayAudio.settings.masterVolume}
                  onChange={(e) =>
                    replayAudio.setMasterVolume(Number(e.target.value))
                  }
                  aria-label="Replay master audio volume"
                />
              </label>

              <label className="live3d-audio-slider">
                <span>Crowd</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={replayAudio.settings.crowdVolume}
                  onChange={(e) =>
                    replayAudio.setCrowdVolume(Number(e.target.value))
                  }
                  aria-label="Replay crowd audio volume"
                />
              </label>

              <button
                type="button"
                className={`mc-mode-btn ${replayAudio.settings.ambienceEnabled ? 'active' : ''}`}
                onClick={() =>
                  replayAudio.setAmbienceEnabled(
                    !replayAudio.settings.ambienceEnabled,
                  )
                }
                aria-pressed={replayAudio.settings.ambienceEnabled}
              >
                <span>
                  Ambience: {replayAudio.settings.ambienceEnabled ? 'On' : 'Off'}
                </span>
              </button>
            </div>

            <div
              className="live3d-audio-test-row"
              role="group"
              aria-label="Test replay stadium audio assets"
            >
              <span className="live3d-audio-test-label">Test Audio:</span>
              {(['AMBIENCE', 'FOUR', 'SIX', 'WICKET'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="mc-mode-btn live3d-audio-test-btn"
                  onClick={() => void replayAudio.triggerTestSound(kind)}
                >
                  {kind === 'AMBIENCE'
                    ? 'Test Ambience'
                    : kind === 'FOUR'
                      ? 'Test FOUR'
                      : kind === 'SIX'
                        ? 'Test SIX'
                        : 'Test WICKET'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Upcoming Match Preview Panel OR Interactive Controls, Over Delivery Selector & Synced Commentary */}
      {isPreview ? (
        <div className="pb-preview-notice">
          <Info size={16} color="#38bdf8" />
          <div>
            <strong>Pre-Match Stadium Preview</strong>
            <p>
              {sequence.limitations[0] ??
                'This fixture has not begun yet. No ball-by-ball deliveries are generated ahead of play.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Broadcast Playback Controller Deck (scoped cleanly to the active over) */}
          <div className="pb-controls-deck">
            <div className="pb-transport-buttons">
              <button
                type="button"
                className="btn-secondary pb-nav-btn"
                onClick={playback.previousBall}
                disabled={!playback.hasPrevious}
                aria-label="Previous Ball"
              >
                <ChevronLeft size={16} />
                <span>Previous</span>
              </button>

              <button
                type="button"
                className="btn-primary pb-play-btn"
                onClick={playback.togglePlay}
                aria-label={playback.isPlaying ? 'Pause' : 'Play'}
              >
                {playback.isPlaying ? <Pause size={16} /> : <Play size={16} />}
                <span>{playback.isPlaying ? 'Pause' : 'Play Over'}</span>
              </button>

              <button
                type="button"
                className="btn-secondary pb-replay-btn"
                onClick={playback.replayCurrentBall}
                aria-label="Replay Current Ball"
              >
                <RotateCcw size={15} />
                <span>Replay Ball</span>
              </button>

              <button
                type="button"
                className="btn-secondary pb-nav-btn"
                onClick={playback.nextBall}
                disabled={!playback.hasNext}
                aria-label="Next Ball"
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>

              {playback.isAtRangeEnd && nextOver && (
                <button
                  type="button"
                  className="btn-secondary pb-next-over-btn"
                  onClick={() => {
                    playback.pause();
                    setSelectedOverNumber(nextOver.overNumber);
                  }}
                >
                  <span>Next Over ({nextOver.overNumber})</span>
                  <ChevronRight size={15} />
                </button>
              )}
            </div>

            <div className="pb-telemetry-pills tabular-nums">
              {activeDelivery && activeOver && (
                <span className="pb-ball-readout">
                  Over <strong>{activeOver.overNumber}</strong> · Ball{' '}
                  <strong data-source-ball={activeDelivery.ballNumber}>
                    {activeDelivery.canonicalBallNumber ?? activeDelivery.ballNumber}
                  </strong>{' '}
                  ({activePositionInOver}/{activeOver.totalCount})
                </span>
              )}
              {outcomeMeta && (
                <span className={`mc-ball-pill outcome-${outcomeMeta.cssOutcome} pb-outcome-badge`}>
                  {outcomeMeta.label}
                </span>
              )}
              <span className="pb-phase-pill">Phase: {playback.phase.toUpperCase()}</span>
            </div>

            <div className="pb-speed-group" role="group" aria-label="Playback speed">
              <span className="pb-toolbar-label">Speed</span>
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`filter-pill ${playback.speed === spd ? 'active' : ''}`}
                  onClick={() => playback.setSpeed(spd)}
                  aria-pressed={playback.speed === spd}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Deliveries within the Selected Over */}
          {activeOver && (
            <div className="pb-over-deliveries-box">
              <div className="pb-over-deliveries-head">
                <div className="pb-over-deliveries-title">
                  <strong>Deliveries in Over {activeOver.overNumber}</strong>
                  {activeOver.isPartialOver && (
                    <span className="pb-over-partial-pill">
                      Partial Over ({activeOver.legalCount} legal
                      {activeOver.hasWide ? ' + wide' : ''}
                      {activeOver.hasNoBall ? ' + no-ball' : ''})
                    </span>
                  )}
                </div>
                {activeOver.summary && (
                  <span className="pb-over-summary-text">{activeOver.summary}</span>
                )}
              </div>

              <div
                className="pb-timeline-strip"
                role="group"
                aria-label={`Deliveries in Over ${activeOver.overNumber}`}
              >
                {activeOver.deliveries.map((del) => {
                  const pill = getShortOutcomePill(del);
                  const isSelected = del.index === playback.selectedIndex;
                  const canonicalLabel = del.canonicalBallNumber ?? del.ballNumber;
  return (
                    <button
                      key={del.id}
                      type="button"
                      className={`pb-timeline-item ${isSelected ? 'active' : ''}`}
                      onClick={() => playback.selectAndPlayBall(del.index)}
                      aria-current={isSelected ? 'step' : undefined}
                      data-source-ball={del.ballNumber}
                      title={
                        canonicalLabel !== del.ballNumber
                          ? `Canonical ${canonicalLabel} (source label ${del.ballNumber})`
                          : `Ball ${canonicalLabel}`
                      }
                    >
                      <span className="pb-tl-over tabular-nums">{canonicalLabel}</span>
                      <span className={`mc-ball-pill outcome-${pill.cssOutcome}`}>{pill.text}</span>
                      <span className="pb-tl-badges-row">
                        <span className={`pb-tl-src-tag ${del.sourceType}`}>
                          {del.sourceType === 'authored' ? 'AUTH' : 'SYN'}
                        </span>
                        {!del.isLegalDelivery && (
                          <span className="pb-tl-extra-tag">
                            {del.outcome === 'wide' ? 'WD' : 'NB'}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Synchronized Commentary & Delivery Breakdown */}
          {activeDelivery && (
            <div className="pb-commentary-sync">
              <div className="pb-commentary-main">
                <div className="pb-commentary-head">
                  <span className="mc-over-tag tabular-nums">
                    Ball {activeDelivery.canonicalBallNumber ?? activeDelivery.ballNumber} · {activeDelivery.bowlerName} to{' '}
                    {activeDelivery.strikerName}
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {activeDelivery.dismissalType && (
                      <span className="mc-wkt-chip">{activeDelivery.dismissalType}</span>
                    )}
                    {!activeDelivery.isAuthoredDelivery && (
                      <span className="pb-synth-tag">
                        SYNTHETIC DELIVERY · NOT HISTORICAL BALL DATA · Synthetic Showcase Commentary
                      </span>
                    )}
                  </div>
                </div>

                <p className="pb-commentary-text">{activeDelivery.commentaryText}</p>

                <div className="pb-trajectory-meta">
                  <span>
                    Visual Line/Length: <strong>{activeDelivery.trajectory.bouncePoint.length}</strong> ·{' '}
                    <strong>{activeDelivery.trajectory.bouncePoint.line}</strong>
                  </span>
                  <span>
                    Shot: <strong>{activeDelivery.trajectory.shotType}</strong> ({activeDelivery.trajectory.fieldZone})
                  </span>
                  <span>
                    Sim Notice: <strong>Visual approximation only (not Hawk-Eye telemetry)</strong>
                  </span>
                </div>
              </div>

              {snap.recentDeliveries.length > 0 && (
                <div className="pb-recent-box">
                  <span className="modal-meta-label">Recent Sequence</span>
                  <div className="pb-recent-pills">
                    {snap.recentDeliveries.map((item) => (
                      <span
                        key={item.id}
                        className={`mc-ball-pill outcome-${
                          item.outcome === 'wicket'
                            ? 'W'
                            : item.outcome === 'dot'
                              ? '0'
                              : item.outcome === 'wide'
                                ? 'WD'
                                : item.outcome === 'no-ball'
                                  ? 'NB'
                                  : item.outcome === 'leg-bye'
                                    ? 'LB'
                                    : item.outcome
                        }`}
                        title={`Ball ${item.ballNumber}: ${item.label}`}
                      >
                        {item.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Structured Data-Quality Warnings when scorecard inconsistencies exist */}
      {sequence.dataQualityWarnings.length > 0 && !isPreview && (
        <div className="pb-warnings-box" role="note" aria-label="Scorecard data-quality notices">
          <Info size={14} color="#fbbf24" />
          <div>
            <strong>Data-Quality &amp; Reconciliation Notices:</strong>{' '}
            {sequence.dataQualityWarnings.join(' · ')}
          </div>
        </div>
      )}

      {/* Honest Data Limitations Disclosure */}
      {sequence.limitations.length > 0 && (
        <div className="pb-limitations-note">
          <ShieldAlert size={14} color="#38bdf8" />
          <div>
            <strong>Simulation &amp; Data Scope:</strong>{' '}
            {sequence.limitations.join(' · ')}
          </div>
        </div>
      )}
    </section>
  );
}
