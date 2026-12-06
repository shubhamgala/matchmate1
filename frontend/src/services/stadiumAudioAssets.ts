export type StadiumAudioEventType =
  | 'FOUR'
  | 'SIX'
  | 'WICKET'
  | 'DOT_BALL'
  | 'MILESTONE_50'
  | 'MILESTONE_100'
  | 'MATCH_WIN';

export type StadiumAudioCategory = 'ambience' | 'reaction';

export interface StadiumAudioAssetSpec {
  id: string;
  category: StadiumAudioCategory;
  eventType?: StadiumAudioEventType;
  /** Placeholder path under public/audio/stadium/ until licensed/original audio files are added. */
  placeholderPath: string;
  description: string;
  loop: boolean;
  defaultGain: number;
  cooldownMs: number;
  priority: number;
  /** True only when no bundled audio binary is shipped yet for this slot. */
  isPlaceholder: boolean;
}

export const STADIUM_AMBIENCE_ASSET: StadiumAudioAssetSpec = {
  id: 'stadium-ambience-loop',
  category: 'ambience',
  placeholderPath: '/audio/stadium/ambience-crowd-loop.mp3',
  description: 'Ambient stadium crowd loop (Mixkit #2111)',
  loop: true,
  defaultGain: 0.35,
  cooldownMs: 0,
  priority: 0,
  isPlaceholder: false,
};

export const STADIUM_EVENT_ASSETS: Record<
  StadiumAudioEventType,
  StadiumAudioAssetSpec
> = {
  FOUR: {
    id: 'event-four-applause',
    category: 'reaction',
    eventType: 'FOUR',
    placeholderPath: '/audio/stadium/four-boundary-applause.mp3',
    description: 'Four boundary applause (placeholder — asset not yet bundled)',
    loop: false,
    defaultGain: 0.72,
    cooldownMs: 1400,
    priority: 2,
    isPlaceholder: false,
  },
  SIX: {
    id: 'event-six-roar',
    category: 'reaction',
    eventType: 'SIX',
    placeholderPath: '/audio/stadium/six-boundary-roar.mp3',
    description: 'Six boundary stadium roar (Mixkit #3022)',
    loop: false,
    defaultGain: 0.88,
    cooldownMs: 1800,
    priority: 3,
    isPlaceholder: false,
  },
  WICKET: {
    id: 'event-wicket-celebration',
    category: 'reaction',
    eventType: 'WICKET',
    placeholderPath: '/audio/stadium/wicket-celebration.mp3',
    description: 'Wicket celebration (Mixkit #363)',
    loop: false,
    defaultGain: 0.92,
    cooldownMs: 2200,
    priority: 4,
    isPlaceholder: false,
  },
  DOT_BALL: {
    id: 'event-dot-ambience',
    category: 'reaction',
    eventType: 'DOT_BALL',
    placeholderPath: '/audio/stadium/dot-ball-ambience.mp3',
    description: 'Dot-ball ambience (Mixkit #2111)',
    loop: false,
    defaultGain: 0.3,
    cooldownMs: 2500,
    priority: 1,
    isPlaceholder: false,
  },
  MILESTONE_50: {
    id: 'event-milestone-50',
    category: 'reaction',
    eventType: 'MILESTONE_50',
    placeholderPath: '/audio/stadium/milestone-50-applause.mp3',
    description: 'Half-century milestone applause (Mixkit #362)',
    loop: false,
    defaultGain: 0.82,
    cooldownMs: 3000,
    priority: 4,
    isPlaceholder: false,
  },
  MILESTONE_100: {
    id: 'event-milestone-100',
    category: 'reaction',
    eventType: 'MILESTONE_100',
    placeholderPath: '/audio/stadium/milestone-100-applause.mp3',
    description: 'Century milestone applause (Mixkit #502)',
    loop: false,
    defaultGain: 0.9,
    cooldownMs: 3500,
    priority: 5,
    isPlaceholder: false,
  },
  MATCH_WIN: {
    id: 'event-match-win',
    category: 'reaction',
    eventType: 'MATCH_WIN',
    placeholderPath: '/audio/stadium/match-win-celebration.mp3',
    description: 'Match-winning celebration (Mixkit #363)',
    loop: false,
    defaultGain: 0.95,
    cooldownMs: 5000,
    priority: 6,
    isPlaceholder: false,
  },
};

export function resolveAudioAssetForEvent(
  eventType: StadiumAudioEventType,
): StadiumAudioAssetSpec {
  return STADIUM_EVENT_ASSETS[eventType];
}

export function listAllRequiredAudioAssets(): StadiumAudioAssetSpec[] {
  return [STADIUM_AMBIENCE_ASSET, ...Object.values(STADIUM_EVENT_ASSETS)];
}
