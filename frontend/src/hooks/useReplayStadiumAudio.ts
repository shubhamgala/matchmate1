import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DemoDeliveryEvent,
  PlaybackPhase,
} from '../types/cricket';
import { listAllRequiredAudioAssets } from '../services/stadiumAudioAssets';
import {
  mapDeliveryOutcomeToAudioEventType,
  StadiumAudioEngine,
  type StadiumAudioSettings,
} from '../services/stadiumAudioEngine';

export interface UseReplayStadiumAudioOptions {
  matchId: string;
  isActiveTab: boolean;
  isPreview: boolean;
  isPlaying: boolean;
  phase: PlaybackPhase;
  activeDelivery: DemoDeliveryEvent | null;
  isLastDeliveryOfCompletedMatch: boolean;
  isSimulatedSequence: boolean;
  strikerRuns: number | null;
}

export interface UseReplayStadiumAudioResult {
  isUnlocked: boolean;
  settings: StadiumAudioSettings;
  unlockAudio: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  setMasterVolume: (volume: number) => void;
  setCrowdVolume: (volume: number) => void;
  setAmbienceEnabled: (enabled: boolean) => void;
  triggerTestSound: (kind: 'AMBIENCE' | 'FOUR' | 'SIX' | 'WICKET') => Promise<void>;
}

export function useReplayStadiumAudio({
  matchId,
  isActiveTab,
  isPreview,
  isPlaying,
  phase,
  activeDelivery,
  isLastDeliveryOfCompletedMatch,
  isSimulatedSequence,
  strikerRuns,
}: UseReplayStadiumAudioOptions): UseReplayStadiumAudioResult {
  const placeholderAssets = listAllRequiredAudioAssets();

  const engineRef = useRef<StadiumAudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new StadiumAudioEngine({
      missingAssetIds: placeholderAssets
        .filter((a) => a.isPlaceholder)
        .map((a) => a.id),
    });
  }

  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [settings, setSettings] = useState<StadiumAudioSettings>(() =>
    engineRef.current!.getSettings(),
  );

  const lastTriggeredDeliveryIdRef = useRef<string | null>(null);
  const recordedMilestonesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!engineRef.current || engineRef.current.isDestroyed()) {
      engineRef.current = new StadiumAudioEngine({
        missingAssetIds: placeholderAssets
          .filter((a) => a.isPlaceholder)
          .map((a) => a.id),
      });
    }
    const engine = engineRef.current;
    return () => {
      engine.destroy();
    };
  }, []);

  useEffect(() => {
    lastTriggeredDeliveryIdRef.current = null;
    recordedMilestonesRef.current.clear();
    engineRef.current?.stop();
  }, [matchId]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!isActiveTab || isPreview || !isPlaying) {
      engine.pause();
    } else if (isUnlocked) {
      engine.resume();
    }
  }, [isActiveTab, isPreview, isPlaying, isUnlocked]);

  // Prevent seeking while paused from queuing stale reactions
  useEffect(() => {
    if (!isPlaying && activeDelivery) {
      lastTriggeredDeliveryIdRef.current = activeDelivery.id;
    }
  }, [isPlaying, activeDelivery]);

  // Trigger crowd reaction when active replay reaches impact/outcome
  useEffect(() => {
    const engine = engineRef.current;
    if (
      !engine ||
      !isActiveTab ||
      isPreview ||
      !isPlaying ||
      !activeDelivery ||
      (phase !== 'impact' && phase !== 'settled')
    ) {
      return;
    }

    if (lastTriggeredDeliveryIdRef.current === activeDelivery.id) return;
    lastTriggeredDeliveryIdRef.current = activeDelivery.id;

    const isSynthetic = isSimulatedSequence;
    const sourceType = isSynthetic ? 'synthetic-replay' : 'authored-sample';

    const audioType = mapDeliveryOutcomeToAudioEventType(activeDelivery.outcome);
    if (audioType) {
      engine.enqueueEvent({
        eventId: `replay:${matchId}:${activeDelivery.id}`,
        eventType: audioType,
        sourceType,
        isSimulatedData: isSynthetic,
      });
    }

    // Do not trigger major historical celebrations from synthetic deliveries
    if (!isSynthetic) {
      if (strikerRuns !== null && strikerRuns >= 50) {
        const tier = strikerRuns >= 100 ? 'MILESTONE_100' : 'MILESTONE_50';
        const key = `replay:${matchId}:${activeDelivery.id}:${tier}`;
        if (!recordedMilestonesRef.current.has(key)) {
          recordedMilestonesRef.current.add(key);
          engine.enqueueEvent({
            eventId: key,
            eventType: tier,
            sourceType,
            isSimulatedData: false,
          });
        }
      }
      if (isLastDeliveryOfCompletedMatch) {
        engine.enqueueEvent({
          eventId: `replay:${matchId}:match-win`,
          eventType: 'MATCH_WIN',
          sourceType,
          isSimulatedData: false,
        });
      }
    }
  }, [
    isActiveTab,
    isPreview,
    isPlaying,
    phase,
    activeDelivery,
    matchId,
    isSimulatedSequence,
    strikerRuns,
    isLastDeliveryOfCompletedMatch,
  ]);

  const syncSettings = useCallback(() => {
    if (!engineRef.current) return;
    setSettings(engineRef.current.getSettings());
    setIsUnlocked(engineRef.current.isUnlocked());
  }, []);

  const unlockAudio = useCallback(async () => {
    if (!engineRef.current) return;
    await engineRef.current.unlock();
    syncSettings();
  }, [syncSettings]);

  const setMuted = useCallback(
    (muted: boolean) => {
      engineRef.current?.setMuted(muted);
      syncSettings();
    },
    [syncSettings],
  );

  const setMasterVolume = useCallback(
    (volume: number) => {
      engineRef.current?.updateSettings({ masterVolume: volume });
      syncSettings();
    },
    [syncSettings],
  );

  const setCrowdVolume = useCallback(
    (volume: number) => {
      engineRef.current?.updateSettings({ crowdVolume: volume });
      syncSettings();
    },
    [syncSettings],
  );

  const setAmbienceEnabled = useCallback(
    (ambienceEnabled: boolean) => {
      engineRef.current?.updateSettings({ ambienceEnabled });
      syncSettings();
    },
    [syncSettings],
  );

  const triggerTestSound = useCallback(
    async (kind: 'AMBIENCE' | 'FOUR' | 'SIX' | 'WICKET') => {
      const engine = engineRef.current;
      if (!engine) return;
      if (!engine.isUnlocked()) {
        await engine.unlock();
      }
      if (kind === 'AMBIENCE') {
        engine.updateSettings({ ambienceEnabled: true, muted: false });
        syncSettings();
        return;
      }
      engine.updateSettings({ muted: false });
      await engine.previewEvent(kind);
      syncSettings();
    },
    [syncSettings],
  );

  return {
    isUnlocked,
    settings,
    unlockAudio,
    setMuted,
    setMasterVolume,
    setCrowdVolume,
    setAmbienceEnabled,
    triggerTestSound,
  };
}
