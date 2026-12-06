import { useEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { RewindChapterId } from '../components/rewind/rewindChapterHelpers';
import {
  findScrollContainer,
  isReducedMotionPreferred,
  registerRadarScrollPlugin,
} from './useRadarScrollSystem';

export interface UseRewindScrollSystemOptions {
  rootRef: RefObject<HTMLDivElement | null>;
  progressFillRef: RefObject<HTMLDivElement | null>;
  structureKey: string;
  narrativeKey: string;
  onActiveChapterChange: (chapterId: RewindChapterId) => void;
}

/**
 * Smoothly scrolls to a specific chapter section inside MatchRewindPage,
 * honoring prefers-reduced-motion automatically.
 */
export function scrollToRewindChapter(
  root: HTMLElement | null,
  chapterId: RewindChapterId,
): void {
  if (!root || typeof window === 'undefined') return;
  const target = root.querySelector<HTMLElement>(
    `[data-rw-chapter="${chapterId}"]`,
  );
  if (!target) return;

  target.scrollIntoView({
    behavior: isReducedMotionPreferred() ? 'auto' : 'smooth',
    block: 'start',
  });
}

function getMomentFromVars(animKind: string | undefined, isTurning: boolean): gsap.TweenVars {
  switch (animKind) {
    case 'wicket-impact':
      return { opacity: 0, y: -14, scale: isTurning ? 0.95 : 0.98 };
    case 'boundary-surge':
      return { opacity: 0, x: -18, scale: 0.98 };
    case 'turning-anchor':
      return { opacity: 0, y: 20, scale: 0.95 };
    case 'partnership-rise':
    default:
      return { opacity: 0, y: 16, scale: isTurning ? 0.97 : 1 };
  }
}

/**
 * Scroll-controlled GSAP ScrollTrigger choreography for Match Rewind (Phase 5.3.1):
 * - Scrubbed story progress bar without per-pixel React re-renders
 * - Active chapter tracking (with IntersectionObserver fallback under reduced motion)
 * - Ch 01 hero zoom + restrained stage entrance
 * - Ch 02 animated scoreboard count-ups
 * - Ch 03 progressive paragraph-by-paragraph narrative reveals
 * - Ch 04 category-specific moment entrances + turning-point emphasis
 * - Ch 05 progressive SVG momentum line drawing & marker reveals
 * - Ch 06 staggered performer reveals & Ch 07 closing sequence
 * - Complete StrictMode & match-switch cleanup via gsap.context()
 */
export function useRewindScrollSystem({
  rootRef,
  progressFillRef,
  structureKey,
  narrativeKey,
  onActiveChapterChange,
}: UseRewindScrollSystemOptions): void {
  // Active chapter observer fallback when prefers-reduced-motion disables ScrollTrigger animations
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined') return;
    if (!isReducedMotionPreferred()) return;

    const progressEl = progressFillRef.current;
    if (progressEl) {
      progressEl.style.transform = 'scaleX(1)';
    }

    const chapters = Array.from(
      root.querySelectorAll<HTMLElement>('[data-rw-chapter]'),
    );
    if (chapters.length === 0 || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const topId = visible[0]?.target.getAttribute(
          'data-rw-chapter',
        ) as RewindChapterId | null;
        if (topId) {
          onActiveChapterChange(topId);
        }
      },
      { threshold: [0.15, 0.45], rootMargin: '-15% 0px -45% 0px' },
    );

    chapters.forEach((ch) => observer.observe(ch));
    return () => observer.disconnect();
  }, [rootRef, progressFillRef, structureKey, narrativeKey, onActiveChapterChange]);

  // Full GSAP ScrollTrigger orchestration when motion is permitted
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined' || isReducedMotionPreferred()) {
      return;
    }

    registerRadarScrollPlugin();
    const scroller = findScrollContainer(root);
    const progressEl = progressFillRef.current;

    const ctx = gsap.context(() => {
      // 1. Scrubbed global chapter story progress bar
      if (progressEl) {
        gsap.set(progressEl, { scaleX: 0, transformOrigin: 'left center' });
        ScrollTrigger.create({
          trigger: root,
          scroller,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.14,
          onUpdate: (self) => {
            progressEl.style.transform = `scaleX(${Math.min(1, Math.max(0.03, self.progress))})`;
          },
        });
      }

      // 2. Active chapter highlighting + distinct, format-aware chapter transitions
      const isTestFormat = structureKey.includes(':TEST:');
      const baseDur = isTestFormat ? 0.54 : 0.4;
      const chapterSections = root.querySelectorAll<HTMLElement>('[data-rw-chapter]');
      chapterSections.forEach((sectionEl, idx) => {
        const chapterId = sectionEl.getAttribute(
          'data-rw-chapter',
        ) as RewindChapterId | null;
        if (!chapterId) return;

        ScrollTrigger.create({
          trigger: sectionEl,
          scroller,
          start: 'top 46%',
          end: 'bottom 46%',
          onEnter: () => onActiveChapterChange(chapterId),
          onEnterBack: () => onActiveChapterChange(chapterId),
        });

        // Distinct restrained entrance per chapter so transitions feel varied without trapping scroll
        if (idx > 0) {
          const fromVars: gsap.TweenVars =
            chapterId === 'ch-02-setup'
              ? { opacity: 0.78, x: -16 }
              : chapterId === 'ch-03-story'
                ? { opacity: 0.8, scale: 0.985 }
                : chapterId === 'ch-05-momentum'
                  ? { opacity: 0.78, x: 16 }
                  : { opacity: 0.8, y: 18 };

          gsap.fromTo(sectionEl, fromVars, {
            opacity: 1,
            x: 0,
            y: 0,
            scale: 1,
            duration: baseDur,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: sectionEl,
              scroller,
              start: 'top 90%',
              once: true,
            },
          });
        }
      });

      // 3. Chapter 01 – Cinematic Opening: subtle background zoom & parallax + restrained hero entrance
      const heroEl = root.querySelector<HTMLElement>('.rw-ch1-hero');
      if (heroEl) {
        const bgZoomEl = heroEl.querySelector<HTMLElement>('.rw-ch1-bg-zoom');
        const lightsEl = heroEl.querySelector<HTMLElement>('.rw-ch1-lights');

        if (bgZoomEl) {
          gsap.fromTo(
            bgZoomEl,
            { scale: 1, yPercent: 0 },
            {
              scale: 1.07,
              yPercent: 6,
              ease: 'none',
              scrollTrigger: {
                trigger: heroEl,
                scroller,
                start: 'top top',
                end: 'bottom top',
                scrub: 0.5,
              },
            },
          );
        }

        if (lightsEl) {
          gsap.fromTo(
            lightsEl,
            { yPercent: -4 },
            {
              yPercent: 9,
              ease: 'none',
              scrollTrigger: {
                trigger: heroEl,
                scroller,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.55,
              },
            },
          );
        }

        const heroStages = heroEl.querySelectorAll<HTMLElement>('[data-rw-stage]');
        if (heroStages.length > 0) {
          gsap.fromTo(
            heroStages,
            { opacity: 0, y: 18 },
            {
              opacity: 1,
              y: 0,
              duration: 0.55,
              stagger: 0.09,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
            },
          );
        }
      }

      // 4. Chapter 02 – Match Setup: animated innings cards & count-up metrics
      const setupEl = root.querySelector<HTMLElement>('[data-rw-chapter="ch-02-setup"]');
      if (setupEl) {
        const setupCards = setupEl.querySelectorAll<HTMLElement>('.rw-setup-innings-card');
        if (setupCards.length > 0) {
          gsap.fromTo(
            setupCards,
            { opacity: 0, y: 20 },
            {
              opacity: 1,
              y: 0,
              duration: 0.45,
              stagger: 0.08,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: setupEl,
                scroller,
                start: 'top 80%',
                once: true,
              },
            },
          );
        }

        const countEls = setupEl.querySelectorAll<HTMLElement>('[data-countup-target]');
        if (countEls.length > 0) {
          ScrollTrigger.create({
            trigger: setupEl,
            scroller,
            start: 'top 78%',
            once: true,
            onEnter: () => {
              countEls.forEach((el) => {
                const rawTarget = Number(el.getAttribute('data-countup-target'));
                const suffix = el.getAttribute('data-countup-suffix') ?? '';
                if (!Number.isFinite(rawTarget)) return;
                const state = { val: 0 };
                gsap.to(state, {
                  val: rawTarget,
                  duration: 0.85,
                  ease: 'power2.out',
                  onUpdate: () => {
                    el.textContent = `${Math.round(state.val)}${suffix}`;
                  },
                  onComplete: () => {
                    el.textContent = `${rawTarget}${suffix}`;
                  },
                });
              });
            },
          });
        }
      }

      // 5. Chapter 03 – The Story Unfolds: progressive paragraph-by-paragraph reveals
      const storyParagraphs = root.querySelectorAll<HTMLElement>('.rw-story-paragraph');
      storyParagraphs.forEach((pEl) => {
        gsap.fromTo(
          pEl,
          { opacity: 0, y: 18, filter: 'blur(4px)' },
          {
            opacity: 1,
            y: 0,
            filter: 'blur(0px)',
            duration: 0.48,
            ease: 'power2.out',
            clearProps: 'transform,opacity,filter',
            scrollTrigger: {
              trigger: pEl,
              scroller,
              start: 'top 87%',
              once: true,
            },
          },
        );
      });

      // 6. Chapter 04 – Moments That Mattered: category-differentiated reveals
      const momentEntries = root.querySelectorAll<HTMLElement>('.rw-moment-entry');
      momentEntries.forEach((entryEl) => {
        const animKind = entryEl.getAttribute('data-moment-anim') ?? undefined;
        const isTurning = entryEl.getAttribute('data-turning-point') === 'true';
        const fromVars = getMomentFromVars(animKind, isTurning);

        gsap.fromTo(entryEl, fromVars, {
          opacity: 1,
          x: 0,
          y: 0,
          scale: 1,
          duration: isTurning ? 0.5 : 0.4,
          ease: isTurning ? 'back.out(1.15)' : 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: entryEl,
            scroller,
            start: 'top 88%',
            once: true,
          },
        });
      });

      // 7. Chapter 05 – The Momentum Shift: progressive SVG path drawing & marker reveal
      const momentumTracks = root.querySelectorAll<HTMLElement>('.rw-mom-track-block');
      momentumTracks.forEach((trackEl) => {
        const svgPaths = trackEl.querySelectorAll<SVGGeometryElement>('.rw-mom-svg-path');
        svgPaths.forEach((pathEl) => {
          const totalLen =
            typeof pathEl.getTotalLength === 'function'
              ? pathEl.getTotalLength()
              : 320;
          const length = Math.max(1, totalLen);
          gsap.set(pathEl, {
            strokeDasharray: length,
            strokeDashoffset: length,
          });
          gsap.to(pathEl, {
            strokeDashoffset: 0,
            duration: 0.72,
            ease: 'power2.inOut',
            scrollTrigger: {
              trigger: trackEl,
              scroller,
              start: 'top 88%',
              once: true,
            },
          });
        });

        const nodes = trackEl.querySelectorAll<HTMLElement>('.rw-mom-node');
        if (nodes.length > 0) {
          gsap.fromTo(
            nodes,
            { opacity: 0, scale: 0.6 },
            {
              opacity: 1,
              scale: 1,
              duration: 0.34,
              stagger: 0.06,
              ease: 'back.out(1.4)',
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: trackEl,
                scroller,
                start: 'top 88%',
                once: true,
              },
            },
          );
        }

        const shiftRows = trackEl.querySelectorAll<HTMLElement>('.rw-mom-shift-item');
        if (shiftRows.length > 0) {
          gsap.fromTo(
            shiftRows,
            { opacity: 0, y: 14 },
            {
              opacity: 1,
              y: 0,
              duration: 0.36,
              stagger: 0.06,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: trackEl,
                scroller,
                start: 'top 86%',
                once: true,
              },
            },
          );
        }
      });

      // 8. Chapter 06 – The Performers: staggered cinematic spreads
      const performersEl = root.querySelector<HTMLElement>('[data-rw-chapter="ch-06-performers"]');
      if (performersEl) {
        const perfCards = performersEl.querySelectorAll<HTMLElement>('.rw-perf-reveal');
        if (perfCards.length > 0) {
          gsap.fromTo(
            perfCards,
            { opacity: 0, y: 20 },
            {
              opacity: 1,
              y: 0,
              duration: 0.44,
              stagger: 0.08,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: performersEl,
                scroller,
                start: 'top 82%',
                once: true,
              },
            },
          );
        }
      }

      // 9. Chapter 07 – The Final Chapter: closing reveal
      const finaleEl = root.querySelector<HTMLElement>('[data-rw-chapter="ch-07-finale"]');
      if (finaleEl) {
        const finaleStages = finaleEl.querySelectorAll<HTMLElement>('[data-rw-finale-stage]');
        if (finaleStages.length > 0) {
          gsap.fromTo(
            finaleStages,
            { opacity: 0, y: 18 },
            {
              opacity: 1,
              y: 0,
              duration: 0.46,
              stagger: 0.08,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: finaleEl,
                scroller,
                start: 'top 84%',
                once: true,
              },
            },
          );
        }
      }

      ScrollTrigger.refresh();
    }, root);

    const refreshTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 240);

    return () => {
      window.clearTimeout(refreshTimer);
      ctx.revert();
    };
  }, [rootRef, progressFillRef, structureKey, narrativeKey, onActiveChapterChange]);
}
