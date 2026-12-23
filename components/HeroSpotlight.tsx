'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import type { UnifiedMovie } from '@/types/movie';

interface HeroSpotlightProps {
  movie: UnifiedMovie;
  posterOverride?: string;
  orbitImages?: string[];
}

interface HeroSlide {
  src: string;
  label: string;
  isMainPoster: boolean;
}

const AUTO_ROTATE_MS = 3500;
const DRAG_THRESHOLD_PX = 36;
const DRAG_CLICK_TOLERANCE_PX = 8;

function subscribeReducedMotion(callback: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function getReducedMotionSnapshot() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function subscribeLowEndDevice(callback: () => void) {
  if (typeof document === 'undefined') return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  return () => observer.disconnect();
}

function getLowEndDeviceSnapshot() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const isTv = document.documentElement.classList.contains('is-tv');
  const nav = window.navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const lowCpu = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
  const lowRam = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const saveData = Boolean(nav.connection?.saveData);
  return isTv || lowCpu || lowRam || saveData;
}

function getServerFalse() {
  return false;
}

function mod(n: number, m: number) {
  return ((n % m) + m) % m;
}

function shortestSignedDelta(fromIndex: number, toIndex: number, count: number) {
  const forward = mod(toIndex - fromIndex, count);
  const backward = forward - count;
  return Math.abs(forward) <= Math.abs(backward) ? forward : backward;
}

const SCOPED_HERO_STYLES = `
/* Scoped styles for HeroSpotlight 3D Ring Carousel & Crossfade Backdrop */
.zzz-hero-bg-layer {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity 800ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity;
}

.zzz-hero-bg-layer.is-active {
  opacity: 1;
}

.zzz-hero-bg-media {
  position: absolute;
  inset: 0;
  transform: scale(1.01) translateZ(0);
  transform-origin: 66% 24%;
  transition: transform 800ms ease-out;
  will-change: transform;
}

.zzz-hero-bg-layer.is-active .zzz-hero-bg-media {
  transform: scale(1.07) translateZ(0);
  transition: transform 6500ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

/* Main poster shift: pushes left-side English title lettering under the left dark scrim
   while framing the two lead actors cleanly and brightly on the right */
.zzz-hero-bg-layer.is-main-poster .zzz-hero-bg-media {
  transform: scale(1.17) translateZ(0);
  transform-origin: 100% 20%;
}

.zzz-hero-bg-layer.is-main-poster.is-active .zzz-hero-bg-media {
  transform: scale(1.23) translateZ(0);
}

.zzz-hero-scrim-ltr {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    90deg,
    rgba(10, 10, 16, 0.96) 0%,
    rgba(10, 10, 16, 0.88) 26%,
    rgba(10, 10, 16, 0.56) 46%,
    rgba(10, 10, 16, 0.14) 68%,
    rgba(10, 10, 16, 0.04) 100%
  );
}

/* Stronger left mask specifically when the main poster with left-aligned title lettering is active */
.zzz-hero-scrim-poster {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 800ms cubic-bezier(0.22, 1, 0.36, 1);
  background: linear-gradient(
    90deg,
    rgba(10, 10, 16, 0.99) 0%,
    rgba(10, 10, 16, 0.97) 33%,
    rgba(10, 10, 16, 0.86) 43%,
    rgba(10, 10, 16, 0.26) 56%,
    transparent 70%
  );
}

.zzz-hero-scrim-poster.is-active {
  opacity: 1;
}

.zzz-hero-scrim-bottom {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(
    to top,
    rgba(13, 13, 19, 0.94) 0%,
    rgba(13, 13, 19, 0.32) 30%,
    transparent 62%
  );
}

/* 3D Ring Carousel */
.zzz-c3d-column {
  --c3d-card-w: 150px;
  --c3d-card-h: 88px;
  --c3d-radius: 146px;
  --c3d-stage-h: 148px;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 100%;
  user-select: none;
}

.zzz-c3d-stage {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: var(--c3d-stage-h);
  perspective: 1050px;
  perspective-origin: 50% 48%;
  touch-action: pan-y;
  cursor: grab;
}

.zzz-c3d-stage.is-dragging {
  cursor: grabbing;
}

.zzz-c3d-floor-glow {
  position: absolute;
  bottom: 4px;
  width: 72%;
  height: 28px;
  border-radius: 9999px;
  background: radial-gradient(
    ellipse at center,
    rgba(225, 29, 72, 0.42) 0%,
    rgba(225, 29, 72, 0.1) 52%,
    transparent 76%
  );
  pointer-events: none;
}

.zzz-c3d-ring {
  position: relative;
  width: var(--c3d-card-w);
  height: var(--c3d-card-h);
  transform-style: preserve-3d;
  transform: rotateX(-5deg) rotateY(var(--c3d-ring-deg, 0deg));
  transition: transform 680ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.zzz-c3d-stage.is-dragging .zzz-c3d-ring {
  transition: none;
}

.zzz-c3d-slot {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transform: rotateY(var(--c3d-slot-angle, 0deg)) translateZ(var(--c3d-radius));
  pointer-events: none;
}

.zzz-c3d-card {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  border-radius: 14px;
  background: #12121a;
  cursor: pointer;
  pointer-events: auto;
  transform: scale(var(--c3d-scale, 0.8)) translateZ(0);
  opacity: var(--c3d-opacity, 0.72);
  transition:
    transform 680ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 680ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform, opacity;
  outline: none;
  backface-visibility: visible;
}

.zzz-c3d-card[data-depth="back"] {
  pointer-events: none;
}

.zzz-c3d-card-clip {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #101018;
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.56);
}

.zzz-c3d-card-dim {
  position: absolute;
  inset: 0;
  border-radius: 14px;
  background: #07070c;
  opacity: var(--c3d-dim, 0.45);
  transition: opacity 680ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.zzz-c3d-card-sheen {
  position: absolute;
  inset: 0;
  border-radius: 14px;
  background: linear-gradient(
    145deg,
    rgba(255, 255, 255, 0.22) 0%,
    transparent 38%,
    rgba(0, 0, 0, 0.25) 100%
  );
  opacity: var(--c3d-sheen, 0.35);
  transition: opacity 680ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

/* Red glowing border layer: static shadow, animates ONLY opacity for 60fps */
.zzz-c3d-card-glow {
  position: absolute;
  inset: -1px;
  border-radius: 15px;
  border: 2px solid #fb2957;
  box-shadow:
    0 0 22px rgba(225, 29, 72, 0.72),
    0 0 42px rgba(225, 29, 72, 0.32),
    inset 0 0 12px rgba(255, 120, 150, 0.28);
  opacity: 0;
  transition: opacity 420ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.zzz-c3d-card[data-front="true"] .zzz-c3d-card-glow {
  opacity: 1;
}

.zzz-c3d-card:focus-visible .zzz-c3d-card-glow {
  opacity: 1;
  border-color: #ffffff;
}

/* Controls bar (arrows + dots) */
.zzz-c3d-controls {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  gap: 0.25rem;
  margin-top: 0.55rem;
  padding: 0 0.2rem;
  border-radius: 9999px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(10, 10, 16, 0.62);
}

.zzz-c3d-arrow {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 9999px;
  border: 0;
  background: transparent;
  color: #f4f4f8;
  cursor: pointer;
  transition: transform 160ms ease, opacity 160ms ease;
}

.zzz-c3d-arrow::before {
  content: "";
  position: absolute;
  width: 32px;
  height: 32px;
  border-radius: 9999px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  z-index: 0;
}

.zzz-c3d-arrow > svg {
  position: relative;
  z-index: 1;
}

.zzz-c3d-arrow:hover::before {
  background: rgba(225, 29, 72, 0.28);
  border-color: rgba(251, 41, 87, 0.65);
}

.zzz-c3d-arrow:hover {
  transform: scale(1.08);
}

.zzz-c3d-arrow:active {
  transform: scale(0.94);
}

.zzz-c3d-dots {
  display: inline-flex;
  align-items: center;
  gap: 0.12rem;
  padding-inline: 0.1rem;
}

.zzz-c3d-dot {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 48px;
  padding: 0 3px;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.zzz-c3d-dot-pill {
  display: block;
  width: 14px;
  height: 5px;
  border-radius: 9999px;
  background: rgba(255, 255, 255, 0.34);
  transform: scaleX(0.42);
  opacity: 0.72;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease;
}

.zzz-c3d-dot[aria-selected="true"] .zzz-c3d-dot-pill {
  background: #e11d48;
  transform: scaleX(1.35);
  opacity: 1;
}

/* Responsive sizing: larger on Tablet, Desktop & Wide */
@media (min-width: 640px) {
  .zzz-c3d-column {
    --c3d-card-w: 186px;
    --c3d-card-h: 108px;
    --c3d-radius: 184px;
    --c3d-stage-h: 178px;
  }
}

@media (min-width: 1024px) {
  .zzz-c3d-column {
    --c3d-card-w: 224px;
    --c3d-card-h: 128px;
    --c3d-radius: 222px;
    --c3d-stage-h: 230px;
  }
  .zzz-c3d-stage {
    perspective: 1200px;
  }
}

@media (min-width: 1280px) {
  .zzz-c3d-column {
    --c3d-card-w: 246px;
    --c3d-card-h: 140px;
    --c3d-radius: 248px;
    --c3d-stage-h: 252px;
  }
  .zzz-c3d-stage {
    perspective: 1300px;
  }
}

/* Low-end device & Android TV simplified shadows (keeps crisp red border without heavy blur) */
.zzz-hero-spotlight[data-low-end="true"] .zzz-hero-bg-layer:not(.is-active),
.zzz-hero-spotlight[data-low-end="true"] .zzz-hero-bg-layer:not(.is-active) .zzz-hero-bg-media {
  will-change: auto;
}

.zzz-hero-spotlight[data-low-end="true"] .zzz-hero-bg-layer.is-active .zzz-hero-bg-media {
  transform: scale(1.01) translateZ(0);
  transition: none;
}

.zzz-hero-spotlight[data-low-end="true"] .zzz-hero-bg-layer.is-main-poster.is-active .zzz-hero-bg-media {
  transform: scale(1.17) translateZ(0);
  transition: none;
}

.zzz-hero-spotlight[data-low-end="true"] .zzz-c3d-card-clip {
  box-shadow: 0 6px 14px rgba(0, 0, 0, 0.45);
}

.zzz-hero-spotlight[data-low-end="true"] .zzz-c3d-card-glow {
  box-shadow: 0 0 0 1px rgba(251, 41, 87, 0.6);
}

.zzz-hero-spotlight[data-low-end="true"] .zzz-c3d-floor-glow {
  display: none;
}

/* Android TV 540p/720p/1080p fit (e.g. FPT Play Box 1920x1080 @320dpi = 960x540 CSS px) */
html.is-tv .zzz-c3d-column {
  --c3d-card-w: 146px;
  --c3d-card-h: 84px;
  --c3d-radius: 132px;
  --c3d-stage-h: 128px;
  order: 2 !important;
  width: 46% !important;
  max-width: 46% !important;
  min-width: 0 !important;
  margin-left: auto !important;
  overflow: hidden !important;
}

html.is-tv .zzz-c3d-controls {
  margin-top: 0.25rem;
  padding: 0.12rem 0.35rem;
  gap: 0.35rem;
}

html.is-tv .zzz-c3d-arrow {
  width: 34px;
  height: 34px;
}

html.is-tv .zzz-c3d-arrow::before {
  width: 26px;
  height: 26px;
}

html.is-tv .zzz-c3d-dot {
  min-width: 18px;
  height: 32px;
}

@media (prefers-reduced-motion: reduce) {
  .zzz-hero-bg-layer,
  .zzz-hero-bg-media,
  .zzz-hero-scrim-poster,
  .zzz-c3d-ring,
  .zzz-c3d-card,
  .zzz-c3d-card-dim,
  .zzz-c3d-card-sheen,
  .zzz-c3d-card-glow,
  .zzz-c3d-arrow,
  .zzz-c3d-dot-pill {
    transition: none !important;
  }
  .zzz-hero-bg-layer.is-active .zzz-hero-bg-media {
    transform: scale(1.01) translateZ(0);
  }
  .zzz-hero-bg-layer.is-main-poster.is-active .zzz-hero-bg-media {
    transform: scale(1.17) translateZ(0);
  }
}
`;

export default function HeroSpotlight({
  movie,
  posterOverride,
  orbitImages,
}: HeroSpotlightProps) {
  const router = useRouter();
  const href = movieHref(movie);
  const defaultBackdrop = posterOverride || movie.thumbUrl || movie.posterUrl;

  // Build ordered slide list: start with main poster so background matches front card from frame 1
  const slides = useMemo<HeroSlide[]>(() => {
    const rawScenes = orbitImages?.filter(Boolean) ?? [];
    if (!rawScenes.length) {
      return defaultBackdrop
        ? [{ src: defaultBackdrop, label: `Poster chính - ${movie.name}`, isMainPoster: Boolean(posterOverride) }]
        : [];
    }

    const seen = new Set<string>();
    const list: HeroSlide[] = [];

    if (defaultBackdrop && !seen.has(defaultBackdrop)) {
      seen.add(defaultBackdrop);
      list.push({
        src: defaultBackdrop,
        label: `Poster chính - ${movie.name}`,
        isMainPoster: Boolean(posterOverride),
      });
    }

    rawScenes.forEach((src, idx) => {
      if (!seen.has(src)) {
        seen.add(src);
        list.push({
          src,
          label: `Cảnh ${idx + 1} - ${movie.name}`,
          isMainPoster: false,
        });
      }
    });

    return list;
  }, [defaultBackdrop, movie.name, orbitImages, posterOverride]);

  const count = slides.length;
  const hasCarousel = count >= 3;
  const angleStep = hasCarousel ? 360 / count : 0;

  // Monotonic virtualIndex ensures seamless 360° wrapping with zero jump-back
  const [virtualIndex, setVirtualIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [dragDeg, setDragDeg] = useState(0);

  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerFalse,
  );
  const isLowEndDevice = useSyncExternalStore(
    subscribeLowEndDevice,
    getLowEndDeviceSnapshot,
    getServerFalse,
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const carouselRegionRef = useRef<HTMLDivElement | null>(null);
  const watchNowRef = useRef<HTMLAnchorElement | null>(null);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const preloadedRef = useRef<Set<string>>(new Set());

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
    moved: false,
  });

  const activeIndex = count > 0 ? mod(virtualIndex, count) : 0;
  const activeSlide = slides[activeIndex];

  const stepBy = useCallback(
    (delta: number) => {
      if (!hasCarousel || delta === 0) return;
      setVirtualIndex((prev) => prev + delta);
    },
    [hasCarousel],
  );

  const goToIndex = useCallback(
    (targetIndex: number) => {
      if (!hasCarousel) return;
      setVirtualIndex((prev) => {
        const current = mod(prev, count);
        const delta = shortestSignedDelta(current, targetIndex, count);
        return prev + delta;
      });
    },
    [count, hasCarousel],
  );

  // Pause auto-rotation when Hero is scrolled off screen
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInView(entry.isIntersecting && entry.intersectionRatio >= 0.15);
        }
      },
      { threshold: [0, 0.15, 0.5] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Preload adjacent slides ahead of crossfade to avoid flashes
  useEffect(() => {
    if (typeof window === 'undefined' || count <= 1) return;
    const indicesToPreload = [
      activeIndex,
      mod(activeIndex + 1, count),
      mod(activeIndex - 1, count),
      mod(activeIndex + 2, count),
    ];
    for (const idx of indicesToPreload) {
      const src = slides[idx]?.src;
      if (!src || preloadedRef.current.has(src)) continue;
      preloadedRef.current.add(src);
      const img = new window.Image();
      img.decoding = 'async';
      img.src = src;
    }
  }, [activeIndex, count, slides]);

  // Auto-rotate every 3.5s; pause on hover, focus, drag, off-screen, hidden tab, or reduced motion
  useEffect(() => {
    if (!hasCarousel || prefersReducedMotion || isHovered || isFocused || isDragging || !isInView) {
      return;
    }

    let timerId: number | null = null;

    const schedule = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      if (document.hidden) return;
      timerId = window.setTimeout(() => {
        setVirtualIndex((prev) => prev + 1);
      }, AUTO_ROTATE_MS);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
      } else {
        schedule();
      }
    };

    schedule();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [hasCarousel, prefersReducedMotion, isHovered, isFocused, isDragging, isInView, virtualIndex]);

  // Drag & swipe handlers (mouse + touch)
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!hasCarousel) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragStateRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: performance.now(),
      velocity: 0,
      moved: false,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;

    if (!drag.moved) {
      // Allow vertical page scroll when gesture is primarily vertical
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > DRAG_CLICK_TOLERANCE_PX) {
        drag.active = false;
        drag.pointerId = null;
        return;
      }
      if (Math.abs(dx) > DRAG_CLICK_TOLERANCE_PX) {
        drag.moved = true;
        setIsDragging(true);
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer capture is optional on synthetic events
        }
      } else {
        return;
      }
    }

    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    drag.velocity = (event.clientX - drag.lastX) / dt;
    drag.lastX = event.clientX;
    drag.lastTime = now;

    setDragDeg(dx * 0.28);
  };

  const finishPointerDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startX;
    const velocity = drag.velocity;
    const wasDragged = drag.moved;

    drag.active = false;
    drag.pointerId = null;

    if (wasDragged) {
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore if capture already released
      }

      if (Math.abs(dx) >= DRAG_THRESHOLD_PX || Math.abs(velocity) >= 0.35) {
        const direction = dx < 0 ? 1 : -1;
        const steps = Math.max(1, Math.min(2, Math.round(Math.abs(dx) / 140)));
        stepBy(direction * steps);
      }

      setIsDragging(false);
      setDragDeg(0);
      window.setTimeout(() => {
        dragStateRef.current.moved = false;
      }, 0);
    }
  };

  // Keyboard & Android TV Remote support on the roving-tabindex front card
  const handleCardKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!hasCarousel) return;

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      const nextIdx = mod(activeIndex - 1, count);
      stepBy(-1);
      window.requestAnimationFrame(() => {
        cardRefs.current[nextIdx]?.focus({ preventScroll: true });
      });
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      const nextIdx = mod(activeIndex + 1, count);
      stepBy(1);
      window.requestAnimationFrame(() => {
        cardRefs.current[nextIdx]?.focus({ preventScroll: true });
      });
      return;
    }

    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Select' || event.keyCode === 23) {
      event.preventDefault();
      event.stopPropagation();
      router.push(href);
      return;
    }

    // Ensure focus can always return cleanly to "Xem ngay" on both Desktop/TV and keyboard
    if (event.key === 'Escape' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      watchNowRef.current?.focus({ preventScroll: true });
    }
  };

  const handleCardClick = (index: number) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    if (index === activeIndex) {
      router.push(href);
    } else {
      goToIndex(index);
    }
  };

  const ringRotationDeg = -(virtualIndex * angleStep) + dragDeg;
  const activeIsMainPoster = Boolean(activeSlide?.isMainPoster);

  return (
    <section
      ref={sectionRef}
      aria-label="Phim nổi bật"
      data-low-end={isLowEndDevice ? 'true' : 'false'}
      className="zzz-hero-spotlight zzz-fade-up relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#0e0e14]"
    >
      <style>{SCOPED_HERO_STYLES}</style>

      <div
        className={`zzz-hero-frame relative w-full ${
          hasCarousel
            ? 'min-h-[420px] sm:min-h-[410px] lg:min-h-[435px] xl:min-h-[468px]'
            : 'min-h-[215px] sm:min-h-[290px] lg:min-h-[340px]'
        }`}
      >
        {/* Crossfading background poster layers (800ms opacity + subtle slow transform zoom) */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {slides.map((slide, index) => {
            const isActive = index === activeIndex;
            const isInitial = index === 0;
            return (
              <div
                key={slide.src}
                className={`zzz-hero-bg-layer ${isActive ? 'is-active' : ''} ${
                  slide.isMainPoster ? 'is-main-poster' : ''
                }`}
              >
                <div className="zzz-hero-bg-media">
                  <Image
                    src={slide.src}
                    alt=""
                    fill
                    priority={isInitial}
                    loading={isInitial ? undefined : 'lazy'}
                    unoptimized
                    sizes="100vw"
                    referrerPolicy="no-referrer"
                    className={`object-cover ${
                      slide.isMainPoster
                        ? 'object-[78%_18%] sm:object-[80%_18%]'
                        : 'object-[center_22%]'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Left-to-right cinematic dark gradient keeping text legible while keeping poster clear */}
        <div aria-hidden="true" className="zzz-hero-scrim-ltr" />
        <div
          aria-hidden="true"
          className={`zzz-hero-scrim-poster ${activeIsMainPoster ? 'is-active' : ''}`}
        />
        <div aria-hidden="true" className="zzz-hero-scrim-bottom" />

        <div
          className={`zzz-hero-content relative z-10 flex h-full w-full flex-col justify-between gap-6 p-4 sm:p-7 lg:p-10 ${
            hasCarousel
              ? 'min-h-[420px] sm:min-h-[410px] lg:min-h-[435px] xl:min-h-[468px] lg:flex-row lg:items-center lg:gap-8'
              : 'min-h-[215px] max-w-2xl justify-end sm:min-h-[290px] lg:min-h-[340px]'
          }`}
        >
          {/* Left half (top on small screens): Movie badges, Vietnamese title & actions */}
          <div className="zzz-hero-meta flex w-full max-w-xl flex-col gap-2.5 sm:gap-3 lg:w-[46%] lg:shrink-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold sm:gap-2 sm:text-xs">
              <span className="rounded-md bg-[var(--accent-solid)] px-2 py-0.5 text-white uppercase tracking-wide shadow-sm">
                Nổi bật
              </span>
              {movie.quality && (
                <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                  {movie.quality}
                </span>
              )}
              {movie.lang && (
                <span className="rounded-md bg-black/65 px-2 py-0.5 text-zinc-100">
                  {movie.lang}
                </span>
              )}
              {movie.year && (
                <span className="rounded-md bg-black/65 px-2 py-0.5 tabular-nums text-zinc-200">
                  {movie.year}
                </span>
              )}
              {movie.episodeCurrent && (
                <span className="hidden rounded-md bg-black/65 px-2 py-0.5 text-zinc-200 sm:inline">
                  {movie.episodeCurrent}
                </span>
              )}
            </div>

            <h2 className="zzz-hero-title text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.75)] sm:text-3xl lg:text-4xl line-clamp-2">
              {movie.name}
            </h2>

            {movie.originName && (
              <p className="truncate text-xs font-medium text-zinc-200/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.75)] sm:text-sm">
                {movie.originName}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
              <Link
                ref={watchNowRef}
                href={href}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(225,29,72,0.35)] transition-transform duration-150 hover:bg-[var(--accent-solid-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95 sm:text-base"
              >
                <Play className="size-4 fill-current sm:size-5" aria-hidden="true" />
                <span>Xem ngay</span>
              </Link>
              <Link
                href={href}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-black/45 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition-transform duration-150 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95 sm:text-base"
              >
                <Info className="size-4 sm:size-5" aria-hidden="true" />
                <span>Chi tiết</span>
              </Link>
            </div>
          </div>

          {/* Right half (stacked below text on small screens): Interactive 3D Ring Carousel */}
          {hasCarousel && (
            <div
              ref={carouselRegionRef}
              role="region"
              aria-roledescription="carousel"
              aria-label={`Bộ sưu tập cảnh phim ${movie.name}`}
              className="zzz-c3d-column lg:w-[54%] lg:self-center"
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
              onFocusCapture={() => setIsFocused(true)}
              onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setIsFocused(false);
                }
              }}
            >
              <div
                className={`zzz-c3d-stage ${isDragging ? 'is-dragging' : ''}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishPointerDrag}
                onPointerCancel={finishPointerDrag}
              >
                <div className="zzz-c3d-floor-glow" aria-hidden="true" />

                <div
                  className="zzz-c3d-ring"
                  style={
                    {
                      '--c3d-ring-deg': `${ringRotationDeg}deg`,
                    } as CSSProperties
                  }
                >
                  {slides.map((slide, index) => {
                    const signedDist = shortestSignedDelta(activeIndex, index, count);
                    const absDist = Math.abs(signedDist);
                    const isFront = absDist === 0;
                    const isNearSide = absDist === 1;
                    const isBack = absDist >= Math.floor(count / 2) && count >= 4;

                    // Front card: larger, sharp, bright; side & back cards: smaller and dimmed
                    const cardScale = isFront ? 1.18 : isNearSide ? 0.86 : isBack ? 0.62 : 0.72;
                    const cardOpacity = isFront ? 1 : isNearSide ? 0.88 : isBack ? 0.4 : 0.62;
                    const cardDim = isFront ? 0 : isNearSide ? 0.42 : isBack ? 0.78 : 0.64;
                    const cardSheen = isFront ? 0.48 : 0.14;
                    const shouldEagerLoad = index === 0 || absDist <= 1;

                    return (
                      <div
                        key={slide.src}
                        className="zzz-c3d-slot"
                        style={
                          {
                            '--c3d-slot-angle': `${index * angleStep}deg`,
                          } as CSSProperties
                        }
                      >
                        <button
                          ref={(el) => {
                            cardRefs.current[index] = el;
                          }}
                          type="button"
                          tabIndex={isFront ? 0 : -1}
                          data-tv-focusable={isFront ? 'true' : undefined}
                          data-front={isFront ? 'true' : 'false'}
                          data-depth={isFront ? 'front' : isBack ? 'back' : 'side'}
                          aria-label={
                            isFront
                              ? `${slide.label} — nhấn OK để mở phim, trái/phải để xoay, lên để về Xem ngay`
                              : `Chọn ${slide.label}`
                          }
                          aria-current={isFront ? 'true' : undefined}
                          onClick={() => handleCardClick(index)}
                          onKeyDown={handleCardKeyDown}
                          className="zzz-c3d-card"
                          style={
                            {
                              '--c3d-scale': cardScale,
                              '--c3d-opacity': cardOpacity,
                              '--c3d-dim': cardDim,
                              '--c3d-sheen': cardSheen,
                            } as CSSProperties
                          }
                        >
                          <span className="zzz-c3d-card-clip">
                            <Image
                              src={slide.src}
                              alt={slide.label}
                              fill
                              priority={index === 0}
                              loading={index === 0 ? undefined : shouldEagerLoad ? 'eager' : 'lazy'}
                              unoptimized
                              draggable={false}
                              sizes="(max-width: 640px) 180px, (max-width: 1024px) 220px, 290px"
                              className="object-cover"
                            />
                            <span className="zzz-c3d-card-dim" aria-hidden="true" />
                            <span className="zzz-c3d-card-sheen" aria-hidden="true" />
                          </span>
                          <span className="zzz-c3d-card-glow" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Navigation controls: Previous / Dot indicators / Next */}
              <div className="zzz-c3d-controls">
                <button
                  type="button"
                  onClick={() => stepBy(-1)}
                  aria-label="Cảnh trước"
                  className="zzz-c3d-arrow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>

                <div className="zzz-c3d-dots" role="tablist" aria-label="Chọn cảnh phim">
                  {slides.map((slide, index) => {
                    const isSelected = index === activeIndex;
                    return (
                      <button
                        key={slide.src}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        aria-label={`Chuyển tới ${slide.label}`}
                        onClick={() => goToIndex(index)}
                        className="zzz-c3d-dot focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        <span className="zzz-c3d-dot-pill" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => stepBy(1)}
                  aria-label="Cảnh tiếp theo"
                  className="zzz-c3d-arrow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
