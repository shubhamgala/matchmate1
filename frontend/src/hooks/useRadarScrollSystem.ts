import { useEffect, useState, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

let scrollPluginRegistered = false;

export function registerRadarScrollPlugin(): void {
  if (typeof window === 'undefined' || scrollPluginRegistered) return;
  gsap.registerPlugin(ScrollTrigger);
  scrollPluginRegistered = true;
}

export function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Inspects ancestors of the provided element to find an actual overflow scroll container.
 * Returns undefined when scrolling happens on the document/window root.
 */
export function findScrollContainer(
  element: HTMLElement | null,
): HTMLElement | undefined {
  if (typeof window === 'undefined' || !element) return undefined;

  let current = element.parentElement;
  while (current && current !== document.body && current !== document.documentElement) {
    const style = window.getComputedStyle(current);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      current.scrollHeight > current.clientHeight + 2
    ) {
      return current;
    }
    current = current.parentElement;
  }

  return undefined;
}

/**
 * Tracks whether an element is near/within the viewport AND the document tab is visible,
 * allowing continuous ambient broadcast loops to pause automatically when hidden or offscreen.
 */
export function useViewportVisibilityPause(
  targetRef: RefObject<HTMLElement | null>,
): boolean {
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    if (isReducedMotionPreferred()) {
      setIsPaused(true);
      return;
    }

    let inViewport = true;
    let docVisible = !document.hidden;

    const syncPaused = () => {
      setIsPaused(!inViewport || !docVisible);
    };

    const handleVisibilityChange = () => {
      docVisible = !document.hidden;
      syncPaused();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    let observer: IntersectionObserver | null = null;
    const el = targetRef.current;
    if (el && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            inViewport = entry.isIntersecting;
            syncPaused();
          }
        },
        { rootMargin: '120px 0px' },
      );
      observer.observe(el);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer?.disconnect();
    };
  }, [targetRef]);

  return isPaused;
}

export interface UseRadarScrollSystemOptions {
  rootRef: RefObject<HTMLDivElement | null>;
  progressFillRef: RefObject<HTMLDivElement | null>;
  structureKey: string;
  layoutRefreshKey: string;
}

/**
 * Coordinates GSAP ScrollTrigger timelines for the Worth-It Radar page:
 * - Thin scroll-progress indicator scrubbed to actual scroll container
 * - Subtle hero stadium-light parallax
 * - Sequential hero broadcast stage reveals (replaying cleanly on re-entry)
 * - Category heading & staggered card entrances with enter/leave reset/replay
 * - Full StrictMode cleanup via gsap.context()
 */
export function useRadarScrollSystem({
  rootRef,
  progressFillRef,
  structureKey,
  layoutRefreshKey,
}: UseRadarScrollSystemOptions): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined') return;

    const progressEl = progressFillRef.current;
    if (isReducedMotionPreferred()) {
      if (progressEl) {
        progressEl.style.transform = 'scaleX(1)';
      }
      return;
    }

    registerRadarScrollPlugin();
    const scroller = findScrollContainer(root);

    const ctx = gsap.context(() => {
      // 1. Thin scroll progress indicator across the Radar experience
      if (progressEl) {
        gsap.set(progressEl, { scaleX: 0, transformOrigin: 'left center' });
        ScrollTrigger.create({
          trigger: root,
          scroller,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.12,
          onUpdate: (self) => {
            progressEl.style.transform = `scaleX(${Math.min(1, Math.max(0.04, self.progress))})`;
          },
        });
      }

      // 2. Featured Broadcast Hero: parallax backdrop + sequential stage reveal
      const heroEl = root.querySelector<HTMLElement>('.radar-cinema-hero');
      if (heroEl) {
        const parallaxLights = heroEl.querySelector<HTMLElement>('.radar-parallax-lights');
        const parallaxHorizon = heroEl.querySelector<HTMLElement>('.radar-stadium-arc');

        if (parallaxLights) {
          gsap.fromTo(
            parallaxLights,
            { yPercent: -6 },
            {
              yPercent: 10,
              ease: 'none',
              scrollTrigger: {
                trigger: heroEl,
                scroller,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.5,
              },
            },
          );
        }

        if (parallaxHorizon) {
          gsap.fromTo(
            parallaxHorizon,
            { yPercent: 4, scale: 0.98 },
            {
              yPercent: -6,
              scale: 1.03,
              ease: 'none',
              scrollTrigger: {
                trigger: heroEl,
                scroller,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.6,
              },
            },
          );
        }

        const heroStages = heroEl.querySelectorAll<HTMLElement>('[data-hero-stage]');
        if (heroStages.length > 0) {
          const heroTl = gsap.timeline({
            paused: true,
            defaults: { ease: 'power2.out' },
          });

          const headlineStage = heroEl.querySelector<HTMLElement>('[data-hero-stage="headline"]');
          const scoreboardStage = heroEl.querySelector<HTMLElement>('[data-hero-stage="scoreboard"]');
          const reactorStage = heroEl.querySelector<HTMLElement>('[data-hero-stage="reactor"]');
          const actionsStage = heroEl.querySelector<HTMLElement>('[data-hero-stage="actions"]');

          if (headlineStage) {
            heroTl.fromTo(
              headlineStage,
              { opacity: 0, y: 14 },
              { opacity: 1, y: 0, duration: 0.34 },
            );
          }
          if (scoreboardStage) {
            heroTl.fromTo(
              scoreboardStage,
              { opacity: 0, y: 12 },
              { opacity: 1, y: 0, duration: 0.32 },
              '-=0.2',
            );
          }
          if (reactorStage) {
            heroTl.fromTo(
              reactorStage,
              { opacity: 0, scale: 0.94 },
              { opacity: 1, scale: 1, duration: 0.38 },
              '-=0.24',
            );
          }
          if (actionsStage) {
            heroTl.fromTo(
              actionsStage,
              { opacity: 0, y: 10 },
              { opacity: 1, y: 0, duration: 0.3 },
              '-=0.22',
            );
          }

          ScrollTrigger.create({
            trigger: heroEl,
            scroller,
            start: 'top 95%',
            end: 'bottom 4%',
            animation: heroTl,
            toggleActions: 'restart reset restart reset',
          });
        }
      }

      // 3. Category Sections: heading reveal & staggered card entrances that replay cleanly
      const sections = root.querySelectorAll<HTMLElement>('.radar-section-block');
      sections.forEach((sectionEl) => {
        const headerEl = sectionEl.querySelector<HTMLElement>('.section-header');
        if (headerEl) {
          const headerTl = gsap.timeline({ paused: true });
          headerTl.fromTo(
            headerEl,
            { opacity: 0, x: -16 },
            { opacity: 1, x: 0, duration: 0.34, ease: 'power2.out' },
          );

          ScrollTrigger.create({
            trigger: headerEl,
            scroller,
            start: 'top 92%',
            end: 'bottom 4%',
            animation: headerTl,
            toggleActions: 'restart reset restart reset',
          });
        }

        const gridEl = sectionEl.querySelector<HTMLElement>('.radar-cinema-grid-list');
        const cards = sectionEl.querySelectorAll<HTMLElement>('.radar-cinema-card');
        if (gridEl && cards.length > 0) {
          const cardsTl = gsap.timeline({ paused: true });
          cardsTl.fromTo(
            cards,
            {
              opacity: 0,
              y: 22,
              rotateX: 4,
              transformPerspective: 900,
            },
            {
              opacity: 1,
              y: 0,
              rotateX: 0,
              duration: 0.38,
              stagger: 0.065,
              ease: 'power2.out',
            },
          );

          ScrollTrigger.create({
            trigger: gridEl,
            scroller,
            start: 'top 92%',
            end: 'bottom 4%',
            animation: cardsTl,
            toggleActions: 'restart reset restart reset',
          });
        }
      });

      ScrollTrigger.refresh();
    }, root);

    const refreshTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 240);

    return () => {
      window.clearTimeout(refreshTimer);
      ctx.revert();
    };
  }, [rootRef, progressFillRef, structureKey]);

  // Refresh ScrollTrigger measurements cleanly when cards expand/collapse without recreating timelines
  useEffect(() => {
    if (typeof window === 'undefined' || isReducedMotionPreferred()) return;
    registerRadarScrollPlugin();
    const rafId = window.requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [layoutRefreshKey]);
}

export interface UseDashboardScrollSystemOptions {
  rootRef: RefObject<HTMLDivElement | null>;
  structureKey: string;
}

/**
 * Reuses the GSAP ScrollTrigger architecture for the Home Dashboard:
 * - Hero parallax and sequential broadcast reveal
 * - Staggered match-card, feature-discovery, and team-card reveals
 * - Replays cleanly when sections re-enter the viewport without duplicate triggers
 */
export function useDashboardScrollSystem({
  rootRef,
  structureKey,
}: UseDashboardScrollSystemOptions): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined' || isReducedMotionPreferred()) {
      return;
    }

    registerRadarScrollPlugin();
    const scroller = findScrollContainer(root);

    const ctx = gsap.context(() => {
      // 1. Featured Broadcast Hero: subtle stadium parallax + sequential stage reveal
      const heroEl = root.querySelector<HTMLElement>('.dash-cinema-hero');
      if (heroEl) {
        const lightsEl = heroEl.querySelector<HTMLElement>('.dash-hero-lights');
        const arcEl = heroEl.querySelector<HTMLElement>('.dash-hero-arc');

        if (lightsEl) {
          gsap.fromTo(
            lightsEl,
            { yPercent: -5 },
            {
              yPercent: 9,
              ease: 'none',
              scrollTrigger: {
                trigger: heroEl,
                scroller,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.5,
              },
            },
          );
        }

        if (arcEl) {
          gsap.fromTo(
            arcEl,
            { yPercent: 4, scale: 0.98 },
            {
              yPercent: -5,
              scale: 1.03,
              ease: 'none',
              scrollTrigger: {
                trigger: heroEl,
                scroller,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.6,
              },
            },
          );
        }

        const stages = heroEl.querySelectorAll<HTMLElement>('[data-dash-stage]');
        if (stages.length > 0) {
          const heroTl = gsap.timeline({
            paused: true,
            defaults: { ease: 'power2.out' },
          });

          const headline = heroEl.querySelector<HTMLElement>('[data-dash-stage="headline"]');
          const scoreboard = heroEl.querySelector<HTMLElement>('[data-dash-stage="scoreboard"]');
          const gauge = heroEl.querySelector<HTMLElement>('[data-dash-stage="gauge"]');
          const actions = heroEl.querySelector<HTMLElement>('[data-dash-stage="actions"]');

          if (headline) {
            heroTl.fromTo(headline, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.32 });
          }
          if (scoreboard) {
            heroTl.fromTo(
              scoreboard,
              { opacity: 0, y: 10 },
              { opacity: 1, y: 0, duration: 0.3 },
              '-=0.18',
            );
          }
          if (gauge) {
            heroTl.fromTo(
              gauge,
              { opacity: 0, scale: 0.94 },
              { opacity: 1, scale: 1, duration: 0.34 },
              '-=0.2',
            );
          }
          if (actions) {
            heroTl.fromTo(
              actions,
              { opacity: 0, y: 8 },
              { opacity: 1, y: 0, duration: 0.28 },
              '-=0.2',
            );
          }

          ScrollTrigger.create({
            trigger: heroEl,
            scroller,
            start: 'top 95%',
            end: 'bottom 4%',
            animation: heroTl,
            toggleActions: 'restart reset restart reset',
          });
        }
      }

      // 2. Section headers + staggered grid items across MatchSections, Feature Discovery, and Teams
      const sectionBlocks = root.querySelectorAll<HTMLElement>('.section-block');
      sectionBlocks.forEach((sectionEl) => {
        const headerEl = sectionEl.querySelector<HTMLElement>('.section-header');
        if (headerEl) {
          const headerTl = gsap.timeline({ paused: true });
          headerTl.fromTo(
            headerEl,
            { opacity: 0, x: -14 },
            { opacity: 1, x: 0, duration: 0.32, ease: 'power2.out' },
          );

          ScrollTrigger.create({
            trigger: headerEl,
            scroller,
            start: 'top 92%',
            end: 'bottom 4%',
            animation: headerTl,
            toggleActions: 'restart reset restart reset',
          });
        }

        const gridContainer =
          sectionEl.querySelector<HTMLElement>('.matches-grid') ??
          sectionEl.querySelector<HTMLElement>('.feature-entry-grid') ??
          sectionEl.querySelector<HTMLElement>('.teams-grid');

        if (!gridContainer) return;

        const items = gridContainer.querySelectorAll<HTMLElement>(
          '.match-card, .feature-entry-card, .team-card',
        );

        if (items.length > 0) {
          const gridTl = gsap.timeline({ paused: true });
          gridTl.fromTo(
            items,
            { opacity: 0, y: 18, rotateX: 3, transformPerspective: 900 },
            {
              opacity: 1,
              y: 0,
              rotateX: 0,
              duration: 0.35,
              stagger: 0.055,
              ease: 'power2.out',
            },
          );

          ScrollTrigger.create({
            trigger: gridContainer,
            scroller,
            start: 'top 92%',
            end: 'bottom 4%',
            animation: gridTl,
            toggleActions: 'restart reset restart reset',
          });
        }
      });

      ScrollTrigger.refresh();
    }, root);

    const refreshTimer = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 240);

    return () => {
      window.clearTimeout(refreshTimer);
      ctx.revert();
    };
  }, [rootRef, structureKey]);
}
