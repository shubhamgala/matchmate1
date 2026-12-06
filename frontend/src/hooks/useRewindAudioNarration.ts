import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  splitBeatIntoSentences,
  type RewindChapterId,
} from '../components/rewind/rewindChapterHelpers';
import type {
  MatchRewindNarrative,
  MatchRewindReport,
} from '../types/cricket';

export type NarrationPlaybackState = 'idle' | 'playing' | 'paused';
export type NarrationSpeed = 0.9 | 1 | 1.15 | 1.3;

export interface RewindNarrationSegment {
  id: string;
  chapterId: RewindChapterId;
  chapterLabel: string;
  text: string;
  /** Index of the Chapter 03 editorial beat when applicable, for synchronized text highlighting. */
  beatIndex?: number;
}

export interface UseRewindAudioNarrationOptions {
  matchId: string;
  report: MatchRewindReport | null;
  narrative: MatchRewindNarrative | null;
  storyLead: string;
  storyParagraphs: string[];
}

export interface UseRewindAudioNarrationResult {
  isSupported: boolean;
  playbackState: NarrationPlaybackState;
  currentSegmentIndex: number;
  totalSegments: number;
  currentChapterLabel: string;
  activeChapterId: RewindChapterId | null;
  activeBeatIndex: number | null;
  activeSentenceIndex: number | null;
  progressPct: number;
  rate: NarrationSpeed;
  play: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  prevChapter: () => void;
  nextChapter: () => void;
  setRate: (nextRate: NarrationSpeed) => void;
}

/**
 * Builds clean, spoken-word narration segments from either the verified Gemini
 * narrative or the explicitly disclosed deterministic fallback summary.
 */
export function buildNarrationSegments({
  report,
  narrative,
  storyLead,
  storyParagraphs,
}: Omit<UseRewindAudioNarrationOptions, 'matchId'>): RewindNarrationSegment[] {
  if (!report) return [];

  const segments: RewindNarrationSegment[] = [];

  if (narrative) {
    segments.push({
      id: 'seg-ch1-opening',
      chapterId: 'ch-01-opening',
      chapterLabel: 'Ch 01 · Opening',
      text: `${narrative.title}. ${narrative.subtitle}.`,
    });

    if (storyLead) {
      segments.push({
        id: 'seg-ch3-lead',
        chapterId: 'ch-03-story',
        chapterLabel: 'Ch 03 · Story Lead',
        text: storyLead,
      });
    }

    storyParagraphs.forEach((para, idx) => {
      segments.push({
        id: `seg-ch3-beat-${idx}`,
        chapterId: 'ch-03-story',
        chapterLabel: `Ch 03 · Beat ${String(idx + 1).padStart(2, '0')}`,
        text: para,
        beatIndex: idx,
      });
    });

    if (narrative.conclusion) {
      segments.push({
        id: 'seg-ch7-finale',
        chapterId: 'ch-07-finale',
        chapterLabel: 'Ch 07 · Final Chapter',
        text: narrative.conclusion,
      });
    }
    return segments;
  }

  // Deterministic fallback narration with explicit non-AI disclosure
  segments.push({
    id: 'seg-fallback-opening',
    chapterId: 'ch-01-opening',
    chapterLabel: 'Ch 01 · Deterministic Summary',
    text: `Deterministic summary fallback active, not AI generated. ${report.summary.storyHeadline}.`,
  });

  if (report.summary.storyOverview) {
    segments.push({
      id: 'seg-fallback-overview',
      chapterId: 'ch-03-story',
      chapterLabel: 'Ch 03 · Deterministic Overview',
      text: report.summary.storyOverview,
    });
  }

  return segments;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Device-generated SpeechSynthesis narration controller structured cleanly
 * around segment queues so a cloud TTS provider can be swapped in later.
 */
export function useRewindAudioNarration({
  matchId,
  report,
  narrative,
  storyLead,
  storyParagraphs,
}: UseRewindAudioNarrationOptions): UseRewindAudioNarrationResult {
  const isSupported = isSpeechSynthesisSupported();
  const [playbackState, setPlaybackState] =
    useState<NarrationPlaybackState>('idle');
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState<number>(0);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState<number | null>(
    null,
  );
  const [rate, setRateState] = useState<NarrationSpeed>(1);

  const sessionIdRef = useRef<number>(0);
  const fallbackTimerRef = useRef<number | null>(null);
  const rateRef = useRef<NarrationSpeed>(rate);
  rateRef.current = rate;

  const segments = useMemo(
    () =>
      buildNarrationSegments({
        report,
        narrative,
        storyLead,
        storyParagraphs,
      }),
    [report, narrative, storyLead, storyParagraphs],
  );

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const cancelSpeech = useCallback(() => {
    sessionIdRef.current += 1;
    clearFallbackTimer();
    if (isSupported) {
      window.speechSynthesis.cancel();
    }
  }, [isSupported, clearFallbackTimer]);

  const stop = useCallback(() => {
    cancelSpeech();
    setPlaybackState('idle');
    setCurrentSegmentIndex(0);
    setActiveSentenceIndex(null);
  }, [cancelSpeech]);

  // Stop speech cleanly on match change, narrative mode change, or unmount
  useEffect(() => {
    stop();
    return () => {
      cancelSpeech();
    };
  }, [matchId, narrative?.narrativeMode, stop, cancelSpeech]);

  const speakSegmentAt = useCallback(
    (index: number) => {
      if (!isSupported || segments.length === 0) return;
      if (index < 0 || index >= segments.length) {
        cancelSpeech();
        setPlaybackState('idle');
        setCurrentSegmentIndex(0);
        return;
      }

      cancelSpeech();
      const activeSession = sessionIdRef.current;
      const seg = segments[index];
      const sentences = splitBeatIntoSentences(seg.text);
      const sentenceRanges: { start: number; end: number }[] = [];
      let cursor = 0;
      sentences.forEach((s) => {
        const found = seg.text.indexOf(s, cursor);
        const start = found >= 0 ? found : cursor;
        const end = start + s.length;
        sentenceRanges.push({ start, end });
        cursor = end;
      });

      const utterance = new SpeechSynthesisUtterance(seg.text);
      utterance.rate = rateRef.current;
      utterance.volume = 1;
      utterance.lang = 'en-US';
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const preferredVoice =
        voices.find((v) => v.lang?.toLowerCase().startsWith('en') && v.localService) ??
        voices.find((v) => v.lang?.toLowerCase().startsWith('en')) ??
        voices[0];
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }
      let receivedBoundary = false;

      utterance.onboundary = (ev) => {
        if (sessionIdRef.current !== activeSession) return;
        if (typeof ev.charIndex !== 'number') return;
        receivedBoundary = true;
        clearFallbackTimer();
        const matchIdx = sentenceRanges.findIndex(
          (r) => ev.charIndex >= r.start && ev.charIndex < r.end,
        );
        if (matchIdx >= 0) {
          setActiveSentenceIndex(matchIdx);
        }
      };

      // Graceful fallback when browser SpeechSynthesis does not fire onboundary reliably
      const startedAt = Date.now();
      if (sentences.length > 1 && typeof window !== 'undefined') {
        fallbackTimerRef.current = window.setInterval(() => {
          if (sessionIdRef.current !== activeSession || receivedBoundary) {
            clearFallbackTimer();
            return;
          }
          const elapsedSec = (Date.now() - startedAt) / 1000;
          const approxChars = elapsedSec * 14 * rateRef.current;
          const estIdx = sentenceRanges.findIndex(
            (r) => approxChars >= r.start && approxChars < r.end,
          );
          if (estIdx >= 0) {
            setActiveSentenceIndex(estIdx);
          }
        }, 350);
      }

      utterance.onend = () => {
        if (sessionIdRef.current !== activeSession) return;
        clearFallbackTimer();
        const nextIdx = index + 1;
        if (nextIdx < segments.length) {
          setCurrentSegmentIndex(nextIdx);
          speakSegmentAt(nextIdx);
        } else {
          setPlaybackState('idle');
          setCurrentSegmentIndex(0);
          setActiveSentenceIndex(null);
        }
      };

      utterance.onerror = () => {
        if (sessionIdRef.current !== activeSession) return;
        clearFallbackTimer();
        setPlaybackState('idle');
        setActiveSentenceIndex(null);
      };

      setCurrentSegmentIndex(index);
      setActiveSentenceIndex(0);
      setPlaybackState('playing');
      // Defer speak() slightly after cancel() to avoid Chromium swallowing the utterance
      window.setTimeout(() => {
        if (sessionIdRef.current !== activeSession) return;
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        window.speechSynthesis.speak(utterance);
      }, 40);
    },
    [isSupported, segments, cancelSpeech, clearFallbackTimer],
  );

  const play = useCallback(() => {
    if (!isSupported || segments.length === 0) return;
    speakSegmentAt(currentSegmentIndex);
  }, [isSupported, segments.length, currentSegmentIndex, speakSegmentAt]);

  const pause = useCallback(() => {
    if (!isSupported || playbackState !== 'playing') return;
    window.speechSynthesis.pause();
    setPlaybackState('paused');
  }, [isSupported, playbackState]);

  const resume = useCallback(() => {
    if (!isSupported || playbackState !== 'paused') return;
    window.speechSynthesis.resume();
    setPlaybackState('playing');
  }, [isSupported, playbackState]);

  const prevChapter = useCallback(() => {
    if (segments.length === 0) return;
    const target = Math.max(0, currentSegmentIndex - 1);
    if (playbackState === 'playing') {
      speakSegmentAt(target);
    } else {
      cancelSpeech();
      setPlaybackState('idle');
      setCurrentSegmentIndex(target);
    }
  }, [segments.length, currentSegmentIndex, playbackState, speakSegmentAt, cancelSpeech]);

  const nextChapter = useCallback(() => {
    if (segments.length === 0) return;
    const target = Math.min(segments.length - 1, currentSegmentIndex + 1);
    if (playbackState === 'playing') {
      speakSegmentAt(target);
    } else {
      cancelSpeech();
      setPlaybackState('idle');
      setCurrentSegmentIndex(target);
    }
  }, [segments.length, currentSegmentIndex, playbackState, speakSegmentAt, cancelSpeech]);

  const setRate = useCallback(
    (nextRate: NarrationSpeed) => {
      setRateState(nextRate);
      rateRef.current = nextRate;
      if (playbackState === 'playing') {
        speakSegmentAt(currentSegmentIndex);
      }
    },
    [playbackState, currentSegmentIndex, speakSegmentAt],
  );

  const activeSeg = segments[currentSegmentIndex] ?? null;
  const progressPct =
    segments.length > 0 && playbackState !== 'idle'
      ? Math.round(((currentSegmentIndex + 1) / segments.length) * 100)
      : 0;

  return {
    isSupported,
    playbackState,
    currentSegmentIndex,
    totalSegments: segments.length,
    currentChapterLabel: activeSeg?.chapterLabel ?? 'Ready to Narrate',
    activeChapterId: playbackState !== 'idle' ? activeSeg?.chapterId ?? null : null,
    activeBeatIndex:
      playbackState !== 'idle' && activeSeg?.beatIndex !== undefined
        ? activeSeg.beatIndex
        : null,
    activeSentenceIndex:
      playbackState !== 'idle' && activeSeg?.beatIndex !== undefined
        ? activeSentenceIndex
        : null,
    progressPct,
    rate,
    play,
    pause,
    resume,
    stop,
    prevChapter,
    nextChapter,
    setRate,
  };
}
