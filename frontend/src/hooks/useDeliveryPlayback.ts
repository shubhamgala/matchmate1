import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSnapshotAtPosition } from '../services/deliveryPlaybackEngine';
import type {
  DeliveryScoreboardSnapshot,
  DemoDeliveryEvent,
  DemoReplaySequence,
  PlaybackPhase,
  PlaybackSpeed,
} from '../types/cricket';

export interface PlaybackIndexRange {
  startIndex: number;
  endIndex: number;
}

export interface UseDeliveryPlaybackOptions {
  sequence: DemoReplaySequence;
  activeRange?: PlaybackIndexRange;
  autoAdvance?: boolean;
  deliveryDurationMs?: number;
}

export interface DeliveryPlaybackState {
  selectedIndex: number;
  phase: PlaybackPhase;
  ballProgress: number;
  isPlaying: boolean;
  speed: PlaybackSpeed;
  currentDelivery: DemoDeliveryEvent | null;
  currentSnapshot: DeliveryScoreboardSnapshot;
  hasNext: boolean;
  hasPrevious: boolean;
  isAtRangeEnd: boolean;
  totalDeliveries: number;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  nextBall: () => void;
  previousBall: () => void;
  replayCurrentBall: () => void;
  selectBall: (index: number) => void;
  selectAndPlayBall: (index: number) => void;
  setSpeed: (speed: PlaybackSpeed) => void;
}

const DEFAULT_DELIVERY_DURATION_MS = 2200;
const AUTO_ADVANCE_PAUSE_MS = 450;

function derivePhaseFromProgress(progress: number): PlaybackPhase {
  if (progress <= 0) return 'idle';
  if (progress < 0.42) return 'bowling';
  if (progress < 0.92) return 'impact';
  return 'settled';
}

export function useDeliveryPlayback({
  sequence,
  activeRange,
  autoAdvance = true,
  deliveryDurationMs = DEFAULT_DELIVERY_DURATION_MS,
}: UseDeliveryPlaybackOptions): DeliveryPlaybackState {
  const totalDeliveries = sequence.deliveries.length;
  const rangeStart =
    totalDeliveries === 0
      ? -1
      : Math.max(0, Math.min(totalDeliveries - 1, activeRange?.startIndex ?? 0));
  const rangeEnd =
    totalDeliveries === 0
      ? -1
      : Math.max(rangeStart, Math.min(totalDeliveries - 1, activeRange?.endIndex ?? totalDeliveries - 1));

  const sequenceKey = `${sequence.matchId}:${sequence.inningsId ?? 'none'}:${totalDeliveries}`;
  const rangeKey = `${rangeStart}:${rangeEnd}`;

  const [selectedIndex, setSelectedIndex] = useState<number>(() =>
    totalDeliveries > 0 ? rangeStart : -1,
  );
  const [phase, setPhase] = useState<PlaybackPhase>(() =>
    totalDeliveries > 0 ? 'settled' : 'idle',
  );
  const [ballProgress, setBallProgress] = useState<number>(() =>
    totalDeliveries > 0 ? 1 : 0,
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeedState] = useState<PlaybackSpeed>(1);

  const rafIdRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const runTokenRef = useRef<number>(0);
  const progressRef = useRef<number>(ballProgress);
  const lastSeqKeyRef = useRef<string>(sequenceKey);
  const lastRangeKeyRef = useRef<string>(rangeKey);

  progressRef.current = ballProgress;

  const cancelLoops = useCallback(() => {
    runTokenRef.current += 1;
    if (rafIdRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (holdTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  // Reset deterministically when match/innings or active over range changes
  useEffect(() => {
    if (lastSeqKeyRef.current !== sequenceKey || lastRangeKeyRef.current !== rangeKey) {
      lastSeqKeyRef.current = sequenceKey;
      lastRangeKeyRef.current = rangeKey;
      cancelLoops();
      setIsPlaying(false);
      if (totalDeliveries > 0 && rangeStart >= 0) {
        progressRef.current = 1;
        setSelectedIndex(rangeStart);
        setBallProgress(1);
        setPhase('settled');
      } else {
        progressRef.current = 0;
        setSelectedIndex(-1);
        setBallProgress(0);
        setPhase('idle');
      }
    }
  }, [sequenceKey, rangeKey, rangeStart, totalDeliveries, cancelLoops]);

  // Clean up on unmount and under StrictMode double-effects
  useEffect(() => {
    return () => {
      cancelLoops();
    };
  }, [cancelLoops]);

  // Controlled RAF playback loop
  useEffect(() => {
    if (!isPlaying || totalDeliveries === 0 || selectedIndex < 0) {
      return;
    }

    cancelLoops();
    const token = ++runTokenRef.current;
    let lastTimestamp: number | null = null;

    const tick = (now: number) => {
      if (runTokenRef.current !== token) return;

      if (lastTimestamp === null) {
        lastTimestamp = now;
      }

      const elapsedMs = Math.max(0, now - lastTimestamp);
      lastTimestamp = now;

      const deltaProgress = (elapsedMs * speed) / deliveryDurationMs;
      const nextProgress = Math.min(1, progressRef.current + deltaProgress);
      progressRef.current = nextProgress;

      setBallProgress(nextProgress);
      setPhase(derivePhaseFromProgress(nextProgress));

      if (nextProgress < 1) {
        rafIdRef.current = window.requestAnimationFrame(tick);
        return;
      }

      rafIdRef.current = null;

      if (autoAdvance && selectedIndex < rangeEnd) {
        holdTimerRef.current = window.setTimeout(() => {
          if (runTokenRef.current !== token) return;
          progressRef.current = 0;
          setSelectedIndex((prev) => Math.min(rangeEnd, prev + 1));
          setBallProgress(0);
          setPhase('bowling');
        }, Math.round(AUTO_ADVANCE_PAUSE_MS / speed));
      } else {
        setIsPlaying(false);
      }
    };

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafIdRef.current = window.requestAnimationFrame(tick);
    }

    return () => {
      cancelLoops();
    };
  }, [
    isPlaying,
    selectedIndex,
    rangeEnd,
    speed,
    totalDeliveries,
    autoAdvance,
    deliveryDurationMs,
    cancelLoops,
  ]);

  const pause = useCallback(() => {
    cancelLoops();
    setIsPlaying(false);
  }, [cancelLoops]);

  const play = useCallback(() => {
    if (totalDeliveries === 0 || rangeStart < 0) return;

    if (selectedIndex < rangeStart || selectedIndex > rangeEnd) {
      progressRef.current = 0;
      setSelectedIndex(rangeStart);
      setBallProgress(0);
      setPhase('bowling');
      setIsPlaying(true);
      return;
    }

    if (progressRef.current >= 1) {
      if (selectedIndex < rangeEnd) {
        progressRef.current = 0;
        setSelectedIndex(selectedIndex + 1);
        setBallProgress(0);
        setPhase('bowling');
      } else {
        progressRef.current = 0;
        setBallProgress(0);
        setPhase('bowling');
      }
    } else if (phase === 'idle') {
      setPhase('bowling');
    }

    setIsPlaying(true);
  }, [totalDeliveries, rangeStart, rangeEnd, selectedIndex, phase]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, pause, play]);

  const selectBall = useCallback(
    (index: number) => {
      if (totalDeliveries === 0 || rangeStart < 0) return;
      cancelLoops();
      setIsPlaying(false);
      const clamped = Math.max(rangeStart, Math.min(rangeEnd, index));
      progressRef.current = 1;
      setSelectedIndex(clamped);
      setBallProgress(1);
      setPhase('settled');
    },
    [totalDeliveries, rangeStart, rangeEnd, cancelLoops],
  );

  const selectAndPlayBall = useCallback(
    (index: number) => {
      if (totalDeliveries === 0 || rangeStart < 0) return;
      cancelLoops();
      const clamped = Math.max(rangeStart, Math.min(rangeEnd, index));
      progressRef.current = 0;
      setSelectedIndex(clamped);
      setBallProgress(0);
      setPhase('bowling');
      setIsPlaying(true);
    },
    [totalDeliveries, rangeStart, rangeEnd, cancelLoops],
  );

  const nextBall = useCallback(() => {
    if (totalDeliveries === 0 || selectedIndex >= rangeEnd) return;
    selectBall(selectedIndex + 1);
  }, [selectedIndex, rangeEnd, totalDeliveries, selectBall]);

  const previousBall = useCallback(() => {
    if (totalDeliveries === 0 || selectedIndex <= rangeStart) return;
    selectBall(selectedIndex - 1);
  }, [selectedIndex, rangeStart, totalDeliveries, selectBall]);

  const replayCurrentBall = useCallback(() => {
    if (totalDeliveries === 0 || rangeStart < 0) return;
    cancelLoops();
    const targetIdx =
      selectedIndex < rangeStart || selectedIndex > rangeEnd ? rangeStart : selectedIndex;
    progressRef.current = 0;
    setSelectedIndex(targetIdx);
    setBallProgress(0);
    setPhase('bowling');
    setIsPlaying(true);
  }, [totalDeliveries, rangeStart, rangeEnd, selectedIndex, cancelLoops]);

  const setSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    setSpeedState(nextSpeed);
  }, []);

  const currentDelivery = useMemo(() => {
    if (selectedIndex < 0 || selectedIndex >= totalDeliveries) return null;
    return sequence.deliveries[selectedIndex];
  }, [sequence.deliveries, selectedIndex, totalDeliveries]);

  const currentSnapshot = useMemo(
    () => getSnapshotAtPosition(sequence, selectedIndex, phase),
    [sequence, selectedIndex, phase],
  );

  return {
    selectedIndex,
    phase,
    ballProgress,
    isPlaying,
    speed,
    currentDelivery,
    currentSnapshot,
    hasNext: totalDeliveries > 0 && selectedIndex < rangeEnd,
    hasPrevious: totalDeliveries > 0 && selectedIndex > rangeStart,
    isAtRangeEnd: totalDeliveries > 0 && selectedIndex >= rangeEnd && phase === 'settled',
    totalDeliveries,
    play,
    pause,
    togglePlay,
    nextBall,
    previousBall,
    replayCurrentBall,
    selectBall,
    selectAndPlayBall,
    setSpeed,
  };
}
