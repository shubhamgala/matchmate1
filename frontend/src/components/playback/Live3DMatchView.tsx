import { Suspense, lazy, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  History,
  Info,
  Moon,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sun,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import {
  useLiveDeliveryPlayback,
  type LiveDeliveryPlaybackState,
} from '../../hooks/useLiveDeliveryPlayback';
import { useLiveStadiumAudio } from '../../hooks/useLiveStadiumAudio';
import type {
  DemoDeliveryEvent,
  LiveConnectionStatus,
  LiveMatchEvent,
  Match,
  MatchCentreData,
  PlaybackOutcome,
  PlaybackSpeed,
  SnapshotBatterState,
  SnapshotBowlerState,
  Team,
} from '../../types/cricket';
import type { CameraPresetId, StadiumLightingMode } from './CricketPitchScene3D';

const LazyCricketPitchScene3D = lazy(() => import('./CricketPitchScene3D'));

export interface Live3DMatchViewContentProps {
  match: Match;
  teamsById: Record<string, Team>;
  liveState: LiveDeliveryPlaybackState;
  isActiveTab?: boolean;
  onOpenReplay?: () => void;
}

export interface Live3DMatchViewProps {
  match: Match;
  centreData?: MatchCentreData;
  teamsById: Record<string, Team>;
  isActiveTab?: boolean;
  onOpenReplay?: () => void;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.75, 1, 1.5];

const CAMERA_OPTIONS: { id: CameraPresetId; label: string }[] = [
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'side', label: 'Side' },
  { id: 'aerial', label: 'Aerial' },
];

const OUTCOME_DISPLAY_MAP: Record<
  PlaybackOutcome,
  { label: string; cssOutcome: string }
> = {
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

const CONNECTION_STATUS_UI: Record<
  LiveConnectionStatus,
  { label: string; toneClass: string }
> = {
  connected: { label: 'Connected', toneClass: 'is-connected' },
  waiting: { label: 'Waiting for Delivery', toneClass: 'is-waiting' },
  updating: { label: 'Updating', toneClass: 'is-updating' },
  delayed: { label: 'Delayed', toneClass: 'is-delayed' },
  demo: { label: 'Demo Feed', toneClass: 'is-demo' },
  disconnected: { label: 'Disconnected', toneClass: 'is-disconnected' },
  error: { label: 'Error', toneClass: 'is-error' },
};

function getShortOutcomePill(del: DemoDeliveryEvent): {
  text: string;
  cssOutcome: string;
} {
  switch (del.outcome) {
    case 'dot':
      return { text: '0', cssOutcome: '0' };
    case 'wicket':
      return { text: 'W', cssOutcome: 'W' };
    case 'wide':
      return {
        text: del.totalDeliveryRuns > 1 ? `${del.totalDeliveryRuns}WD` : 'WD',
        cssOutcome: 'WD',
      };
    case 'no-ball':
      return {
        text: del.totalDeliveryRuns > 1 ? `${del.totalDeliveryRuns}NB` : 'NB',
        cssOutcome: 'NB',
      };
    case 'leg-bye':
      return { text: `${del.totalDeliveryRuns}LB`, cssOutcome: 'LB' };
    default:
      return { text: del.outcome, cssOutcome: del.outcome };
  }
}

function formatBatterLine(batter: SnapshotBatterState | null): string {
  if (!batter) return '—';
  if (batter.runs !== null && batter.balls !== null) {
    return `${batter.name} ${batter.runs} (${batter.balls})`;
  }
  return `${batter.name} +${batter.windowRuns} (${batter.windowBalls} in feed)`;
}

function formatBowlerLine(bowler: SnapshotBowlerState | null): string {
  if (!bowler) return '—';
  if (
    bowler.overs !== null &&
    bowler.runs !== null &&
    bowler.wickets !== null
  ) {
    return `${bowler.name} ${bowler.wickets}-${bowler.runs} (${bowler.overs})`;
  }
  return `${bowler.name} ${bowler.windowWickets}-${bowler.windowRuns} (${bowler.windowOvers} in feed)`;
}

function formatLastUpdated(iso: string | null): string {
  if (!iso) return 'Awaiting event';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Recently updated';
  return parsed.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function renderStatusIcon(status: LiveConnectionStatus) {
  switch (status) {
    case 'connected':
      return <Radio size={12} />;
    case 'updating':
      return <Activity size={12} />;
    case 'waiting':
      return <Clock size={12} />;
    case 'delayed':
      return <AlertCircle size={12} />;
    case 'error':
      return <AlertCircle size={12} />;
    case 'disconnected':
      return <WifiOff size={12} />;
    case 'demo':
    default:
      return <Radio size={12} />;
  }
}

export function Live3DMatchViewContent({
  match,
  teamsById,
  liveState,
  isActiveTab = true,
  onOpenReplay,
}: Live3DMatchViewContentProps) {
  const [cameraAngle, setCameraAngle] = useState<CameraPresetId>('broadcast');
  const [prefer2DFallback, setPrefer2DFallback] = useState<boolean>(false);
  const [lightingMode, setLightingMode] = useState<StadiumLightingMode>(() =>
    match.format === 'TEST' ? 'day' : 'night',
  );

  const isCompleted = match.status === 'completed';
  const isUpcoming = match.status === 'upcoming';
  const isLive = match.status === 'live';

  const stadiumAudio = useLiveStadiumAudio({
    matchId: match.id,
    isLive,
    isActiveTab,
    liveState,
  });

  const statusMeta = CONNECTION_STATUS_UI[liveState.connectionStatus];
  const snapshot = liveState.liveSnapshot;
  const feedSnapshot = liveState.latestFeedSnapshot;
  const activeDelivery = liveState.activeDelivery;
  const displayDelivery =
    activeDelivery ?? liveState.lastCompletedEvent?.delivery ?? null;

  const battingTeamId =
    displayDelivery?.battingTeamId ??
    snapshot.battingTeamId ??
    match.homeTeamId;
  const bowlingTeamId =
    displayDelivery?.bowlingTeamId ??
    snapshot.bowlingTeamId ??
    match.awayTeamId;
  const battingTeam = teamsById[battingTeamId];
  const bowlingTeam = teamsById[bowlingTeamId];

  const battingName = battingTeam?.shortName ?? battingTeam?.name ?? 'BAT';
  const bowlingName = bowlingTeam?.shortName ?? bowlingTeam?.name ?? 'BOWL';

  const latestInnings =
    match.innings.find((inn) => inn.isBatting) ??
    match.innings[match.innings.length - 1];
  const scorePrimary =
    snapshot.teamRuns !== null && snapshot.teamWickets !== null
      ? `${snapshot.teamRuns}/${snapshot.teamWickets}`
      : latestInnings
        ? `${latestInnings.runs}/${latestInnings.wickets}`
        : '0/0';
  const oversLabel = snapshot.overs ?? latestInnings?.overs ?? '0.0';

  const feedScoreLabel =
    feedSnapshot.teamRuns !== null && feedSnapshot.teamWickets !== null
      ? `${feedSnapshot.teamRuns}/${feedSnapshot.teamWickets} (${feedSnapshot.overs ?? '0.0'} ov)`
      : null;

  const activeOutcomeMeta = displayDelivery
    ? OUTCOME_DISPLAY_MAP[displayDelivery.outcome]
    : null;

  const criticalReconciliationWarnings = liveState.reconciliationWarnings.filter(
    (msg) =>
      /conflict|reconcile|mismatch|incomplete|tally|scorecard|differs|notation|normalizes/i.test(
        msg,
      ),
  );

  const displayBallLabel =
    liveState.activeCanonicalBallLabel ??
    displayDelivery?.canonicalBallNumber ??
    displayDelivery?.ballNumber ??
    null;

  const sceneDelivery =
    displayDelivery && displayBallLabel
      ? {
          ...displayDelivery,
          canonicalBallNumber: displayBallLabel,
          overInProgressNumber:
            liveState.activeOverInProgress ?? displayDelivery.overInProgressNumber,
        }
      : displayDelivery;

  return (
    <section
      className="live3d-theatre"
      aria-label="Live 3D Match Experience"
      data-live-status={liveState.connectionStatus}
    >
      {/* Top Disclosure & Live Telemetry Strip */}
      <div className="live3d-header-bar">
        <div className="live3d-header-left">
          <div className="live3d-badges-row">
            <span className="live3d-demo-badge">
              {liveState.isDemoProvider
                ? 'DEMO LIVE FEED · SAMPLE MATCH DATA'
                : `LIVE FEED · ${liveState.providerLabel.toUpperCase()}`}
            </span>

            <span
              className={`live3d-status-pill ${statusMeta.toneClass}`}
              role="status"
              aria-live="polite"
            >
              {renderStatusIcon(liveState.connectionStatus)}
              <span>{statusMeta.label}</span>
            </span>

            {liveState.isDisplayBehindFeed && (
              <span className="live3d-behind-pill">
                {liveState.isVisualPaused ? 'Visual Paused' : 'Syncing'} ·{' '}
                {liveState.pendingQueueCount} Queued
              </span>
            )}
          </div>

          <h2 className="live3d-title">
            {teamsById[match.homeTeamId]?.shortName ?? match.homeTeamId} vs{' '}
            {teamsById[match.awayTeamId]?.shortName ?? match.awayTeamId} · Live 3D
          </h2>
          <p className="live3d-subtitle">
            <span>{match.series}</span>
            <span aria-hidden="true">·</span>
            <span>{match.venue}</span>
            <span aria-hidden="true">·</span>
            <span>Last sync: {formatLastUpdated(liveState.lastUpdatedISO)}</span>
          </p>
        </div>

        <div className="live3d-header-actions">
          {onOpenReplay && (
            <button
              type="button"
              className="mc-mode-btn"
              onClick={onOpenReplay}
            >
              <History size={14} />
              <span>Open 3D Replay</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Error Notice (non-crashing fallback) */}
      {liveState.errorMessage && (
        <div className="live3d-alert-banner is-error" role="alert">
          <AlertCircle size={15} />
          <span>{liveState.errorMessage}</span>
        </div>
      )}

      {/* Completed Match Honest State (no synthetic live broadcast) */}
      {isCompleted && (
        <div className="live3d-terminal-card">
          <div className="live3d-terminal-main">
            <div className="live3d-terminal-eyebrow">
              <CheckCircle2 size={15} />
              <span>NO LIVE FEED ACTIVE · MATCH COMPLETED</span>
            </div>
            <h3>{match.statusText || 'Full match already concluded'}</h3>
            <p>
              Live 3D streams only ongoing deliveries and does not simulate
              post-match action as live. Switch to 3D Replay to inspect every
              over and ball from the full innings archive.
            </p>
            <div className="live3d-terminal-scores tabular-nums">
              {match.innings.map((inn, idx) => (
                <span key={`${inn.teamId}-${idx}`}>
                  {teamsById[inn.teamId]?.shortName ?? inn.teamId}: {inn.runs}/
                  {inn.wickets} ({inn.overs} ov)
                </span>
              ))}
            </div>
          </div>

          {onOpenReplay && (
            <button
              type="button"
              className="pb-play-btn"
              onClick={onOpenReplay}
            >
              <History size={15} />
              <span>Open 3D Replay (Full Innings)</span>
            </button>
          )}
        </div>
      )}

      {/* Upcoming Match Pre-Match Waiting State */}
      {isUpcoming && (
        <div className="live3d-terminal-card is-upcoming">
          <div className="live3d-terminal-main">
            <div className="live3d-terminal-eyebrow">
              <Clock size={15} />
              <span>PRE-MATCH WAITING · MATCH NOT STARTED</span>
            </div>
            <h3>Waiting for First Delivery</h3>
            <p>
              {match.statusText ||
                `Scheduled start at ${match.venue}. Live 3D will begin animating automatically as soon as real or feed deliveries arrive—no future deliveries are pre-generated.`}
            </p>
          </div>
          {onOpenReplay && (
            <button
              type="button"
              className="mc-mode-btn"
              onClick={onOpenReplay}
            >
              <History size={14} />
              <span>View 3D Replay Preview</span>
            </button>
          )}
        </div>
      )}

      {/* Live Match Scoreboard Strip */}
      {isLive && (
        <div className="pb-scoreboard-strip live3d-scoreboard-strip">
          <div className="pb-score-primary">
            <div className="pb-score-team-line">
              <span
                className="pb-team-dot"
                style={{ backgroundColor: battingTeam?.primaryColor ?? '#38bdf8' }}
              />
              <span className="pb-team-code">{battingName}</span>
              <span className="pb-vs-bowler">vs {bowlingName}</span>
              {liveState.isReplayingLast ? (
                <span className="live3d-phase-badge is-animating">
                  Replaying Last Ball
                </span>
              ) : liveState.isAnimating ? (
                <span className="live3d-phase-badge is-animating">
                  Animating Delivery
                </span>
              ) : liveState.isVisualPaused ? (
                <span className="live3d-phase-badge is-paused">
                  Visual Paused
                </span>
              ) : (
                <span className="live3d-phase-badge is-waiting">
                  Waiting for Next Delivery
                </span>
              )}
            </div>

            <div className="pb-score-main tabular-nums">
              <span className="pb-runs-wkts">{scorePrimary}</span>
              <span className="pb-overs-pill">({oversLabel} ov)</span>
            </div>

            <div className="pb-rates-row tabular-nums">
              {snapshot.currentRunRate && (
                <span>CRR {snapshot.currentRunRate}</span>
              )}
              {snapshot.targetRemaining !== null && (
                <span className="pb-chase-need">
                  Need {snapshot.targetRemaining} runs
                  {snapshot.requiredRunRate
                    ? ` · RRR ${snapshot.requiredRunRate}`
                    : ''}
                </span>
              )}
            </div>

            {liveState.isDisplayBehindFeed && feedScoreLabel && (
              <div className="live3d-feed-diff-note tabular-nums">
                <strong>Latest feed:</strong> {feedScoreLabel}
                {liveState.latestFeedEvent
                  ? ` · Ball ${
                      liveState.latestFeedEvent.canonicalBallNumber ??
                      liveState.latestFeedEvent.delivery.canonicalBallNumber ??
                      liveState.latestFeedEvent.delivery.ballNumber
                    }`
                  : ''}
                {liveState.isVisualPaused
                  ? ` (visual paused · ${liveState.pendingQueueCount} queued)`
                  : ` (${liveState.pendingQueueCount} incoming queued)`}
              </div>
            )}
          </div>

          <div className="pb-score-actors tabular-nums">
            <div className="pb-actor-card">
              <span className="pb-actor-role">Striker</span>
              <strong className="pb-actor-line">
                {formatBatterLine(snapshot.striker)}
              </strong>
            </div>
            <div className="pb-actor-card">
              <span className="pb-actor-role">Non-Striker</span>
              <strong className="pb-actor-line">
                {formatBatterLine(snapshot.nonStriker)}
              </strong>
            </div>
            <div className="pb-actor-card">
              <span className="pb-actor-role">Bowler</span>
              <strong className="pb-actor-line">
                {formatBowlerLine(snapshot.bowler)}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Transparent Data-Quality / Scorecard Reconciliation Notice */}
      {isLive && criticalReconciliationWarnings.length > 0 && (
        <div className="pb-warnings-box" role="status">
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Scorecard &amp; Feed Notice: </strong>
            <span>{criticalReconciliationWarnings.join(' · ')}</span>
          </div>
        </div>
      )}

      {/* Dominant 3D Stadium Stage (reuses exact lazy-loaded CricketPitchScene3D) */}
      <div className="pb-stage-shell">
        <div className="pb-stage-toolbar">
          <div
            className="pb-camera-group"
            role="group"
            aria-label="Live camera angle presets"
          >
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

          <div className="live3d-stage-right-tools">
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
              <span>Loading Live 3D Cricket Stadium...</span>
            </div>
          }
        >
          <LazyCricketPitchScene3D
            delivery={sceneDelivery}
            phase={isLive ? liveState.phase : 'idle'}
            speed={liveState.speed}
            cameraAngle={cameraAngle}
            isPaused={!isLive || liveState.isVisualPaused || !isActiveTab}
            ballProgress={isLive ? liveState.ballProgress : 0}
            matchFormat={match.format}
            battingTeam={battingTeam}
            bowlingTeam={bowlingTeam}
            lightingMode={lightingMode}
            prefer2DFallback={prefer2DFallback}
            height={480}
          />
        </Suspense>

        {/* Phase 6.2 – Stadium Audio Control Panel */}
        <div
          className="live3d-audio-panel"
          role="region"
          aria-label="Live 3D Stadium Audio Controls"
        >
          <div className="live3d-audio-head">
            <div className="live3d-audio-title-row">
              {stadiumAudio.settings.muted ? (
                <VolumeX size={14} />
              ) : (
                <Volume2 size={14} />
              )}
              <strong>Stadium Audio</strong>
              {stadiumAudio.hasPlaceholderAssetsOnly && (
                <span className="live3d-audio-asset-pill">
                  Audio Assets Unavailable (Placeholder Registry)
                </span>
              )}
            </div>
            <span className="live3d-audio-disclosure">
              {liveState.isDemoProvider
                ? 'Simulated demo feed — reactions are not from a genuine live cricket broadcast.'
                : 'Structured live event audio controller.'}
            </span>
          </div>

          <div className="live3d-audio-controls">
            {!stadiumAudio.isUnlocked ? (
              <button
                type="button"
                className="btn-primary live3d-audio-unlock-btn"
                onClick={() => void stadiumAudio.unlockAudio()}
              >
                <Volume2 size={14} />
                <span>Enable Stadium Audio</span>
              </button>
            ) : (
              <button
                type="button"
                className={`mc-mode-btn ${stadiumAudio.settings.muted ? 'active' : ''}`}
                onClick={() =>
                  stadiumAudio.setMuted(!stadiumAudio.settings.muted)
                }
                aria-pressed={stadiumAudio.settings.muted}
              >
                {stadiumAudio.settings.muted ? (
                  <VolumeX size={13} />
                ) : (
                  <Volume2 size={13} />
                )}
                <span>{stadiumAudio.settings.muted ? 'Muted' : 'Mute'}</span>
              </button>
            )}

            <label className="live3d-audio-slider">
              <span>Master</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={stadiumAudio.settings.masterVolume}
                onChange={(e) =>
                  stadiumAudio.setMasterVolume(Number(e.target.value))
                }
                aria-label="Master audio volume"
              />
            </label>

            <label className="live3d-audio-slider">
              <span>Crowd</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={stadiumAudio.settings.crowdVolume}
                onChange={(e) =>
                  stadiumAudio.setCrowdVolume(Number(e.target.value))
                }
                aria-label="Crowd audio volume"
              />
            </label>

            <button
              type="button"
              className={`mc-mode-btn ${stadiumAudio.settings.ambienceEnabled ? 'active' : ''}`}
              onClick={() =>
                stadiumAudio.setAmbienceEnabled(
                  !stadiumAudio.settings.ambienceEnabled,
                )
              }
              aria-pressed={stadiumAudio.settings.ambienceEnabled}
            >
              <span>
                Ambience: {stadiumAudio.settings.ambienceEnabled ? 'On' : 'Off'}
              </span>
            </button>
          </div>

          <div className="live3d-audio-test-row" role="group" aria-label="Test stadium audio assets">
            <span className="live3d-audio-test-label">Test Audio:</span>
            {(['AMBIENCE', 'FOUR', 'SIX', 'WICKET'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className="mc-mode-btn live3d-audio-test-btn"
                onClick={() => void stadiumAudio.triggerTestSound(kind)}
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
      </div>

      {/* Unified Live Visual Controls, Connected Commentary & Horizontal Delivery Strip */}
      {isLive && (
        <div className="live3d-controls-panel">
          <div className="live3d-transport-bar">
            <div className="pb-transport-buttons">
              <button
                type="button"
                className="btn-primary pb-play-btn"
                onClick={liveState.toggleVisualPause}
              >
                {liveState.isVisualPaused ? (
                  <>
                    <Play size={15} />
                    <span>
                      {liveState.pendingQueueCount > 0
                        ? `Resume Live (${liveState.pendingQueueCount} Queued)`
                        : 'Resume Visual'}
                    </span>
                  </>
                ) : (
                  <>
                    <Pause size={15} />
                    <span>Pause Visual</span>
                  </>
                )}
              </button>

              <button
                type="button"
                className="mc-mode-btn"
                onClick={liveState.replayLastCompleted}
                disabled={!liveState.lastCompletedEvent || liveState.isAnimating}
              >
                <RotateCcw size={14} />
                <span>Replay Last Ball</span>
              </button>
            </div>

            <div
              className="pb-speed-group"
              role="group"
              aria-label="Live animation speed"
            >
              <span className="pb-toolbar-label">Speed</span>
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`mc-mode-btn ${liveState.speed === spd ? 'active' : ''}`}
                  onClick={() => liveState.setSpeed(spd)}
                  aria-pressed={liveState.speed === spd}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          {displayDelivery ? (
            <div className="live3d-commentary-card">
              <div className="live3d-commentary-head">
                <div className="live3d-commentary-badges tabular-nums">
                  <span className="live3d-ball-chip">
                    Ball {displayBallLabel} · {oversLabel} ov
                  </span>
                  {activeOutcomeMeta && (
                    <span
                      className={`mc-ball-pill outcome-${activeOutcomeMeta.cssOutcome} pb-outcome-badge`}
                    >
                      {activeOutcomeMeta.label}
                    </span>
                  )}
                  {liveState.isReplayingLast && (
                    <span className="live3d-replay-chip">
                      Replaying Last Ball (Live Score Held)
                    </span>
                  )}
                </div>
                <span className="live3d-matchup-meta">
                  {displayDelivery.bowlerName} to {displayDelivery.strikerName}
                </span>
              </div>
              <p className="live3d-commentary-text">
                {displayDelivery.commentaryText}
              </p>
            </div>
          ) : (
            <div className="live3d-commentary-card">
              <div className="live3d-commentary-head">
                <span className="live3d-ball-chip">Live Feed Standing By</span>
                <span className="live3d-matchup-meta">
                  Waiting for next incoming delivery
                </span>
              </div>
              <p className="live3d-commentary-text">
                Connected to live feed. Deliveries animate automatically as they
                arrive without pre-generating future balls.
              </p>
            </div>
          )}

          {/* Horizontal Scrollable Recent Live Deliveries Strip */}
          {liveState.recentEvents.length > 0 && (
            <div className="live3d-deliveries-section">
              <div className="live3d-deliveries-head">
                <span>
                  Recent Live Deliveries ({liveState.recentEvents.length} shown)
                </span>
                {liveState.pendingQueueCount > 0 && (
                  <span className="live3d-queue-meta tabular-nums">
                    {liveState.pendingQueueCount} incoming queued
                  </span>
                )}
              </div>
              <div
                className="live3d-deliveries-track"
                role="list"
                aria-label="Recent live deliveries"
              >
                {liveState.recentEvents.map((ev: LiveMatchEvent) => {
                  const pill = getShortOutcomePill(ev.delivery);
                  const isCurrent = displayDelivery?.id === ev.delivery.id;
                  return (
                    <div
                      key={ev.eventKey}
                      role="listitem"
                      className={`live3d-delivery-card ${
                        isCurrent ? 'is-current' : ''
                      }`}
                    >
                      <span className="live3d-delivery-ball tabular-nums">
                        {ev.canonicalBallNumber ??
                          ev.delivery.canonicalBallNumber ??
                          ev.delivery.ballNumber}
                      </span>
                      <span
                        className={`mc-ball-pill outcome-${pill.cssOutcome} live3d-delivery-outcome`}
                      >
                        {pill.text}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Honest Data Limitations Disclosure Footer */}
      {liveState.limitations.length > 0 && (
        <div className="pb-disclosure-footer">
          <div className="pb-disclosure-title">
            <Info size={14} />
            <span>Live Feed Scope &amp; Telemetry Transparency</span>
          </div>
          <ul className="pb-disclosure-list">
            {liveState.limitations.map((item) => (
              <li key={item}>
                <ShieldAlert size={12} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function Live3DMatchView({
  match,
  centreData,
  teamsById,
  isActiveTab = true,
  onOpenReplay,
}: Live3DMatchViewProps) {
  const liveState = useLiveDeliveryPlayback({
    match,
    centreData,
    teamsById,
    isActiveTab,
  });

  return (
    <Live3DMatchViewContent
      match={match}
      teamsById={teamsById}
      liveState={liveState}
      isActiveTab={isActiveTab}
      onOpenReplay={onOpenReplay}
    />
  );
}
