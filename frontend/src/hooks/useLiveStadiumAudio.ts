import { useCallback, useEffect, useRef, useState } from 'react';
import {
  listAllRequiredAudioAssets,
} from '../services/stadiumAudioAssets';
import {
  mapDeliveryOutcomeToAudioEventType,
  StadiumAudioEngine,
  type StadiumAudioSettings,
} from '../services/stadiumAudioEngine';
import type { LiveDeliveryPlaybackState } from './useLiveDeliveryPlayback';

export interface UseLiveStadiumAudioOptions {
  matchId: string;
  isLive: boolean;
  isActiveTab: boolean;
  liveState: LiveDeliveryPlaybackState;
}

export interface UseLiveStadiumAudioResult {
  isUnlocked: boolean;
  hasPlaceholderAssetsOnly: boolean;
  settings: StadiumAudioSettings;
  unlockAudio: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  setMasterVolume: (volume: number) => void;
  setCrowdVolume: (volume: number) => void;
  setAmbienceEnabled: (enabled: boolean) => void;
  triggerTestSound: (kind: 'AMBIENCE' | 'FOUR' | 'SIX' | 'WICKET') => Promise<void>;
}

export function useLiveStadiumAudio({
  matchId,
  isLive,
  isActiveTab,
  liveState,
}: UseLiveStadiumAudioOptions): UseLiveStadiumAudioResult {
  const placeholderAssets = listAllRequiredAudioAssets();
  const hasPlaceholderAssetsOnly = placeholderAssets.every((a) => a.isPlaceholder);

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

  const lastHandledDeliveryIdRef = useRef<string | null>(null);
  const recordedMilestonesRef = useRef<Set<string>>(new Set());

  // Clean up audio resources on unmount; recreate if StrictMode tore down the previous instance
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
    lastHandledDeliveryIdRef.current = null;
    recordedMilestonesRef.current.clear();
    engineRef.current?.stop();
  }, [matchId]);

  // Pause when leaving Live 3D tab or when match is not live
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!isActiveTab || !isLive) {
      engine.pause();
    } else if (isUnlocked) {
      engine.resume();
    }
  }, [isActiveTab, isLive, isUnlocked]);

  // React only to newly completed structured delivery events (never rerenders)
  const completedEvent = liveState.lastCompletedEvent;
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !isLive || !isActiveTab || !completedEvent) return;

    const deliveryId = completedEvent.delivery.id;
    if (lastHandledDeliveryIdRef.current === deliveryId) return;
    lastHandledDeliveryIdRef.current = deliveryId;

    const sourceType = liveState.isDemoProvider
      ? 'authored-sample'
      : 'live-feed';
    const isSimulatedData = liveState.isDemoProvider;

    const audioType = mapDeliveryOutcomeToAudioEventType(
      completedEvent.delivery.outcome,
    );
    if (audioType) {
      engine.enqueueEvent({
        eventId: `${matchId}:${deliveryId}`,
        eventType: audioType,
        sourceType,
        isSimulatedData,
      });
    }

    const striker = liveState.liveSnapshot.striker;
    if (striker && striker.runs !== null && striker.runs >= 50) {
      const tier = striker.runs >= 100 ? 'MILESTONE_100' : 'MILESTONE_50';
      const milestoneKey = `${matchId}:${striker.name}:${tier}`;
      if (!recordedMilestonesRef.current.has(milestoneKey)) {
        recordedMilestonesRef.current.add(milestoneKey);
        engine.enqueueEvent({
          eventId: milestoneKey,
          eventType: tier,
          sourceType,
          isSimulatedData,
        });
      }
    }
  }, [
    completedEvent,
    isLive,
    isActiveTab,
    matchId,
    liveState.isDemoProvider,
    liveState.liveSnapshot.striker,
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
    [liveState.isDemoProvider, syncSettings],
  );

  return {
    isUnlocked,
    hasPlaceholderAssetsOnly,
    settings,
    unlockAudio,
    setMuted,
    setMasterVolume,
    setCrowdVolume,
    setAmbienceEnabled,
    triggerTestSound,
  };
}
