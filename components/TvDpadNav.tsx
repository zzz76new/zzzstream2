'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

const FOCUSABLE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '.streamx-player[tabindex="0"]',
  '[data-tv-focusable="true"]:not([tabindex="-1"])',
].join(',');

function isVisibleFocusable(el: HTMLElement): boolean {
  if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') return false;
  const style = getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none' || style.pointerEvents === 'none') return false;
  if (Number.parseFloat(style.opacity) === 0) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  // Skip hidden player controls while controls are faded out
  const player = el.closest('.streamx-player[data-controls="false"]');
  if (player && el !== player && !player.matches(':has(:focus-visible)')) return false;
  return true;
}

function zoneOf(el: HTMLElement): 'sidebar' | 'content' {
  return el.closest('.streamx-sidebar') ? 'sidebar' : 'content';
}

function findBestCandidate(active: HTMLElement, candidates: HTMLElement[], key: string): HTMLElement | null {
  const origin = active.getBoundingClientRect();
  const ox = origin.left + origin.width / 2;
  const oy = origin.top + origin.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const el of candidates) {
    if (el === active || el.contains(active) || active.contains(el)) continue;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = cx - ox;
    const dy = cy - oy;

    const inDirection =
      (key === 'ArrowRight' && dx > 10) ||
      (key === 'ArrowLeft' && dx < -10) ||
      (key === 'ArrowDown' && dy > 10) ||
      (key === 'ArrowUp' && dy < -10);
    if (!inDirection) continue;

    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const primary = horizontal ? Math.abs(dx) : Math.abs(dy);
    const cross = horizontal ? Math.abs(dy) : Math.abs(dx);
    // Heavily favor items aligned on the same row/column
    const sameRowOverlap = horizontal
      ? Math.min(origin.bottom, rect.bottom) - Math.max(origin.top, rect.top) > 0
      : Math.min(origin.right, rect.right) - Math.max(origin.left, rect.left) > 0;
    const crossWeight = sameRowOverlap ? 0.6 : 2.6;
    const score = primary + cross * crossWeight;

    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

export default function TvDpadNav() {
  const pathname = usePathname();

  // On Android TV, put initial focus on the main primary action or first card on navigation.
  useEffect(() => {
    if (!document.documentElement.classList.contains('is-tv')) return;
    const tryFocus = () => {
      const active = document.activeElement;
      if (active && active !== document.body && active !== document.documentElement) return true;
      const target =
        document.querySelector<HTMLElement>('main .streamx-player[tabindex="0"]') ??
        document.querySelector<HTMLElement>('main .zzz-hero-spotlight a[href]') ??
        document.querySelector<HTMLElement>('main a[href], main input:not([type="hidden"]), main button:not([disabled])');
      if (target && isVisibleFocusable(target)) {
        target.focus({ preventScroll: true });
        return document.activeElement === target;
      }
      return false;
    };
    const t1 = window.setTimeout(() => { if (!tryFocus()) window.setTimeout(tryFocus, 350); }, 120);
    return () => window.clearTimeout(t1);
  }, [pathname]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;

      const isTv = document.documentElement.classList.contains('is-tv');
      const target = event.target instanceof HTMLElement ? event.target : null;

      // Support Android TV remote DPAD_CENTER / Select key
      if (event.key === 'Select' || event.keyCode === 23) {
        if (target && (target.matches('a[href], button:not([disabled]), [role="button"]'))) {
          event.preventDefault();
          target.click();
        }
        return;
      }

      const isTextInput = target instanceof HTMLInputElement && !['range', 'checkbox', 'radio', 'button', 'submit'].includes(target.type);
      const isTextArea = target instanceof HTMLTextAreaElement || Boolean(target?.isContentEditable);
      const isSelect = target instanceof HTMLSelectElement;
      const isRange = target instanceof HTMLInputElement && target.type === 'range';

      // Remote Back button when not editing text
      if (
        event.key === 'BrowserBack' ||
        (isTv && event.key === 'Backspace' && !isTextInput && !isTextArea)
      ) {
        event.preventDefault();
        window.history.back();
        return;
      }

      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      if (target?.closest('[data-native-keys="true"]')) return;

      // Keep Left/Right inside text inputs & range sliders, but allow Up/Down to leave single-line inputs
      if (isTextArea || isSelect) return;
      if ((isTextInput || isRange) && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return;

      // Inside .streamx-player root (focused directly on player container), let PlaybackControls handle keys
      if (target?.matches('.streamx-player')) return;

      const items = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isVisibleFocusable);
      if (!items.length) return;

      const active = document.activeElement instanceof HTMLElement && items.includes(document.activeElement)
        ? document.activeElement
        : null;

      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const scrollBehavior: ScrollBehavior = prefersReduced || isTv ? 'auto' : 'smooth';

      if (!active) {
        const first = items.find((el) => el.closest('main')) ?? items[0];
        if (first) {
          event.preventDefault();
          first.focus({ preventScroll: true });
          first.scrollIntoView({ behavior: scrollBehavior, block: 'nearest', inline: 'center' });
        }
        return;
      }

      const activeZone = zoneOf(active);
      let pool = items;

      // Inside a horizontal toolbar (e.g. video player controls), Left/Right stays on the toolbar first
      const toolbar = active.closest('.streamx-playback-actions');
      if (toolbar && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        const toolbarItems = items.filter((el) => toolbar.contains(el));
        const toolbarNext = findBestCandidate(active, toolbarItems, event.key);
        if (toolbarNext) {
          event.preventDefault();
          toolbarNext.focus({ preventScroll: true });
          return;
        }
      }

      // Keep Up/Down strictly inside current zone (never accidentally jump from main/header into TV sidebar rail!)
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        pool = items.filter((el) => zoneOf(el) === activeZone);
      } else if (activeZone === 'sidebar' && event.key === 'ArrowRight') {
        pool = items.filter((el) => zoneOf(el) === 'content');
      } else if (activeZone === 'content' && event.key === 'ArrowLeft') {
        // First try another item to the left within content; only cross into sidebar if at left edge
        const sameZoneLeft = findBestCandidate(active, items.filter((el) => zoneOf(el) === 'content'), 'ArrowLeft');
        if (sameZoneLeft) {
          event.preventDefault();
          sameZoneLeft.focus({ preventScroll: true });
          sameZoneLeft.scrollIntoView({ behavior: scrollBehavior, block: 'nearest', inline: 'center' });
          return;
        }
        pool = items.filter((el) => zoneOf(el) === 'sidebar');
      }

      const best = findBestCandidate(active, pool, event.key);
      if (best) {
        event.preventDefault();
        best.focus({ preventScroll: true });
        best.scrollIntoView({ behavior: scrollBehavior, block: 'nearest', inline: 'center' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return null;
}
