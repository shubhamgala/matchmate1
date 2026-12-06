import type { PlaybackOutcome } from '../types/cricket';
import {
  resolveAudioAssetForEvent,
  STADIUM_AMBIENCE_ASSET,
  type StadiumAudioAssetSpec,
  type StadiumAudioEventType,
} from './stadiumAudioAssets';

export type StadiumAudioSourceType =
  | 'live-feed'
  | 'authored-sample'
  | 'synthetic-replay'
  | 'summary-derived';

export interface StadiumAudioEventInput {
  eventId: string;
  eventType: StadiumAudioEventType;
  sourceType: StadiumAudioSourceType;
  isSimulatedData: boolean;
  timestampMs?: number;
}

export interface StadiumAudioSettings {
  enabled: boolean;
  muted: boolean;
  masterVolume: number;
  crowdVolume: number;
  announcementVolume: number;
  ambienceEnabled: boolean;
  eventToggles: Record<StadiumAudioEventType, boolean>;
}

export interface AudioElementLike {
  src: string;
  loop: boolean;
  volume: number;
  paused: boolean;
  currentTime: number;
  play: () => Promise<void>;
  pause: () => void;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export type AudioFactory = (src: string) => AudioElementLike;

export interface StadiumAudioEngineOptions {
  audioFactory?: AudioFactory;
  now?: () => number;
  initialSettings?: Partial<StadiumAudioSettings>;
  /** Optional set of asset IDs known to be missing; defaults to empty and gracefully handles runtime load/play errors. */
  missingAssetIds?: Iterable<string>;
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function createDefaultStadiumAudioSettings(): StadiumAudioSettings {
  return {
    enabled: false,
    muted: false,
    masterVolume: 0.8,
    crowdVolume: 0.75,
    announcementVolume: 0.85,
    ambienceEnabled: true,
    eventToggles: {
      FOUR: true,
      SIX: true,
      WICKET: true,
      DOT_BALL: true,
      MILESTONE_50: true,
      MILESTONE_100: true,
      MATCH_WIN: true,
    },
  };
}

export function mapDeliveryOutcomeToAudioEventType(
  outcome: PlaybackOutcome,
): StadiumAudioEventType | null {
  switch (outcome) {
    case '4':
      return 'FOUR';
    case '6':
      return 'SIX';
    case 'wicket':
      return 'WICKET';
    case 'dot':
      return 'DOT_BALL';
    default:
      return null;
  }
}

function defaultAudioFactory(src: string): AudioElementLike {
  if (typeof Audio === 'undefined') {
    throw new Error('HTMLAudioElement is unavailable in this environment.');
  }
  const el = new Audio(src);
  return {
    get src() {
      return el.src;
    },
    set src(v: string) {
      el.src = v;
    },
    get loop() {
      return el.loop;
    },
    set loop(v: boolean) {
      el.loop = v;
    },
    get volume() {
      return el.volume;
    },
    set volume(v: number) {
      el.volume = v;
    },
    get paused() {
      return el.paused;
    },
    get currentTime() {
      return el.currentTime;
    },
    set currentTime(v: number) {
      el.currentTime = v;
    },
    play: () => el.play(),
    pause: () => el.pause(),
    addEventListener: (type, listener) => el.addEventListener(type, listener),
    removeEventListener: (type, listener) =>
      el.removeEventListener(type, listener),
  };
}

export class StadiumAudioEngine {
  private settings: StadiumAudioSettings;
  private readonly audioFactory: AudioFactory;
  private readonly now: () => number;
  private readonly missingAssetIds: Set<string>;

  private unlocked = false;
  private destroyed = false;
  private isPaused = false;
  private isPlayingEvent = false;

  private ambienceEl: AudioElementLike | null = null;
  private activeEventEl: AudioElementLike | null = null;
  private activeEventCleanup: (() => void) | null = null;

  private readonly queue: StadiumAudioEventInput[] = [];
  private readonly processedEventIds = new Set<string>();
  private readonly lastPlayedByType = new Map<StadiumAudioEventType, number>();
  private readonly playedHistory: StadiumAudioEventInput[] = [];
  private readonly lastErrors: string[] = [];

  private visibilityHandler: (() => void) | null = null;

  constructor(options: StadiumAudioEngineOptions = {}) {
    const defaults = createDefaultStadiumAudioSettings();
    this.settings = {
      ...defaults,
      ...options.initialSettings,
      masterVolume: clampVolume(
        options.initialSettings?.masterVolume ?? defaults.masterVolume,
      ),
      crowdVolume: clampVolume(
        options.initialSettings?.crowdVolume ?? defaults.crowdVolume,
      ),
      announcementVolume: clampVolume(
        options.initialSettings?.announcementVolume ??
          defaults.announcementVolume,
      ),
      eventToggles: {
        ...defaults.eventToggles,
        ...(options.initialSettings?.eventToggles ?? {}),
      },
    };
    this.audioFactory = options.audioFactory ?? defaultAudioFactory;
    this.now = options.now ?? (() => Date.now());
    this.missingAssetIds = new Set(options.missingAssetIds ?? []);

    if (typeof document !== 'undefined') {
      this.visibilityHandler = () => {
        if (document.hidden) {
          this.pause();
        } else if (this.settings.enabled && !this.settings.muted) {
          this.resume();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  isDestroyed(): boolean {
    return this.destroyed;
  }

  getSettings(): StadiumAudioSettings {
    return {
      ...this.settings,
      eventToggles: { ...this.settings.eventToggles },
    };
  }

  getQueueSnapshot(): StadiumAudioEventInput[] {
    return [...this.queue];
  }

  getPlayedHistory(): StadiumAudioEventInput[] {
    return [...this.playedHistory];
  }

  getErrors(): string[] {
    return [...this.lastErrors];
  }

  updateSettings(patch: Partial<StadiumAudioSettings>): void {
    if (this.destroyed) return;
    this.settings = {
      ...this.settings,
      ...patch,
      masterVolume: clampVolume(
        patch.masterVolume ?? this.settings.masterVolume,
      ),
      crowdVolume: clampVolume(patch.crowdVolume ?? this.settings.crowdVolume),
      announcementVolume: clampVolume(
        patch.announcementVolume ?? this.settings.announcementVolume,
      ),
      eventToggles: {
        ...this.settings.eventToggles,
        ...(patch.eventToggles ?? {}),
      },
    };

    this.syncVolumes();

    if (!this.settings.enabled || this.settings.muted) {
      this.stopAmbience();
      if (this.activeEventEl) {
        this.activeEventEl.volume = 0;
      }
    } else if (this.unlocked && this.settings.ambienceEnabled && !this.isPaused) {
      void this.startAmbience();
    }
  }

  setMuted(muted: boolean): void {
    this.updateSettings({ muted });
  }

  setEventEnabled(eventType: StadiumAudioEventType, enabled: boolean): void {
    this.updateSettings({
      eventToggles: {
        ...this.settings.eventToggles,
        [eventType]: enabled,
      },
    });
  }

  /**
   * Must be invoked from a real user gesture to satisfy browser autoplay restrictions.
   */
  async unlock(): Promise<boolean> {
    if (this.destroyed) return false;
    this.unlocked = true;
    this.settings.enabled = true;

    if (this.settings.ambienceEnabled && !this.settings.muted && !this.isPaused) {
      await this.startAmbience();
    }
    return true;
  }

  enqueueEvent(event: StadiumAudioEventInput): boolean {
    if (this.destroyed) return false;
    if (!event.eventId || !event.eventId.trim()) return false;
    if (this.processedEventIds.has(event.eventId)) {
      return false;
    }

    if (!this.unlocked || !this.settings.enabled || this.settings.muted) {
      return false;
    }

    if (!this.settings.eventToggles[event.eventType]) {
      return false;
    }

    const asset = resolveAudioAssetForEvent(event.eventType);
    const currentMs = event.timestampMs ?? this.now();
    const lastMs = this.lastPlayedByType.get(event.eventType);
    if (lastMs !== undefined && currentMs - lastMs < asset.cooldownMs) {
      return false;
    }

    this.processedEventIds.add(event.eventId);
    this.queue.push(event);
    void this.drainQueue();
    return true;
  }

  pause(): void {
    if (this.destroyed) return;
    this.isPaused = true;
    this.ambienceEl?.pause();
    this.activeEventEl?.pause();
  }

  resume(): void {
    if (this.destroyed || !this.unlocked || !this.settings.enabled) return;
    this.isPaused = false;
    if (this.settings.ambienceEnabled && !this.settings.muted) {
      void this.startAmbience();
    }
    if (this.activeEventEl && !this.settings.muted) {
      void this.safePlay(this.activeEventEl, 'active-event-resume');
    } else {
      void this.drainQueue();
    }
  }

  stop(): void {
    this.queue.length = 0;
    this.isPlayingEvent = false;
    this.stopActiveEvent();
    this.stopAmbience();
  }

  /**
   * Immediately previews a specific event sound for manual UI testing,
   * replacing any active reaction clip without altering live-feed deduplication or queue rules.
   */
  async previewEvent(eventType: StadiumAudioEventType): Promise<boolean> {
    if (this.destroyed || !this.unlocked || !this.settings.enabled || this.settings.muted) {
      return false;
    }
    const asset = resolveAudioAssetForEvent(eventType);
    if (this.missingAssetIds.has(asset.id)) {
      return false;
    }
    this.queue.length = 0;
    this.isPlayingEvent = false;
    this.stopActiveEvent();

    try {
      const el = this.audioFactory(asset.placeholderPath);
      el.loop = false;
      el.volume = this.computeCrowdGain(asset);
      this.activeEventEl = el;
      this.isPlayingEvent = true;

      const finish = () => {
        if (this.activeEventEl !== el) return;
        this.stopActiveEvent();
        this.isPlayingEvent = false;
      };
      el.addEventListener('ended', finish);
      el.addEventListener('error', finish);
      this.activeEventCleanup = () => {
        el.removeEventListener('ended', finish);
        el.removeEventListener('error', finish);
      };

      const played = await this.safePlay(el, asset.id);
      if (!played) finish();
      return played;
    } catch (err) {
      this.recordError(asset.id, err);
      this.stopActiveEvent();
      this.isPlayingEvent = false;
      return false;
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.stop();
    this.destroyed = true;
    this.unlocked = false;
    this.processedEventIds.clear();
    this.lastPlayedByType.clear();
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  private computeCrowdGain(asset: StadiumAudioAssetSpec): number {
    if (this.settings.muted || !this.settings.enabled) return 0;
    return clampVolume(
      this.settings.masterVolume * this.settings.crowdVolume * asset.defaultGain,
    );
  }

  private syncVolumes(): void {
    if (this.ambienceEl) {
      this.ambienceEl.volume = this.computeCrowdGain(STADIUM_AMBIENCE_ASSET);
    }
  }

  private async startAmbience(): Promise<void> {
    if (
      this.destroyed ||
      !this.unlocked ||
      !this.settings.enabled ||
      !this.settings.ambienceEnabled ||
      this.settings.muted
    ) {
      return;
    }
    if (this.missingAssetIds.has(STADIUM_AMBIENCE_ASSET.id)) {
      return;
    }
    try {
      if (!this.ambienceEl) {
        this.ambienceEl = this.audioFactory(
          STADIUM_AMBIENCE_ASSET.placeholderPath,
        );
        this.ambienceEl.loop = true;
      }
      this.ambienceEl.volume = this.computeCrowdGain(STADIUM_AMBIENCE_ASSET);
      await this.safePlay(this.ambienceEl, STADIUM_AMBIENCE_ASSET.id);
    } catch (err) {
      this.recordError(STADIUM_AMBIENCE_ASSET.id, err);
    }
  }

  private stopAmbience(): void {
    if (!this.ambienceEl) return;
    try {
      this.ambienceEl.pause();
      this.ambienceEl.currentTime = 0;
    } catch {}
  }

  private stopActiveEvent(): void {
    if (this.activeEventCleanup) {
      this.activeEventCleanup();
      this.activeEventCleanup = null;
    }
    if (this.activeEventEl) {
      try {
        this.activeEventEl.pause();
        this.activeEventEl.currentTime = 0;
      } catch {}
      this.activeEventEl = null;
    }
  }

  private async drainQueue(): Promise<void> {
    if (
      this.destroyed ||
      this.isPaused ||
      this.isPlayingEvent ||
      this.queue.length === 0
    ) {
      return;
    }

    const nextEvent = this.queue.shift();
    if (!nextEvent) return;

    const asset = resolveAudioAssetForEvent(nextEvent.eventType);
    this.lastPlayedByType.set(
      nextEvent.eventType,
      nextEvent.timestampMs ?? this.now(),
    );
    this.playedHistory.push(nextEvent);

    if (this.missingAssetIds.has(asset.id)) {
      void this.drainQueue();
      return;
    }

    this.isPlayingEvent = true;
    try {
      const el = this.audioFactory(asset.placeholderPath);
      el.loop = false;
      el.volume = this.computeCrowdGain(asset);
      this.activeEventEl = el;

      const finish = () => {
        if (this.activeEventEl !== el) return;
        this.stopActiveEvent();
        this.isPlayingEvent = false;
        void this.drainQueue();
      };

      el.addEventListener('ended', finish);
      el.addEventListener('error', finish);
      this.activeEventCleanup = () => {
        el.removeEventListener('ended', finish);
        el.removeEventListener('error', finish);
      };

      const played = await this.safePlay(el, asset.id);
      if (!played) {
        finish();
      }
    } catch (err) {
      this.recordError(asset.id, err);
      this.stopActiveEvent();
      this.isPlayingEvent = false;
      void this.drainQueue();
    }
  }

  private async safePlay(
    el: AudioElementLike,
    label: string,
  ): Promise<boolean> {
    try {
      await el.play();
      return true;
    } catch (err) {
      this.recordError(label, err);
      return false;
    }
  }

  private recordError(label: string, err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    this.lastErrors.push(`${label}: ${msg}`);
  }
}
