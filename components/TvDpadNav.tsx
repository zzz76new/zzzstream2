'use client';

import { useEffect } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  '[data-tv-focusable="true"]:not([tabindex="-1"])',
].join(',');

function isTypingOrVideoControl(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest('[data-native-keys="true"]'));
}

export default function TvDpadNav() {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (isTypingOrVideoControl(event.target)) return;

      if (event.key === 'BrowserBack' || (event.key === 'Backspace' && document.documentElement.classList.contains('is-tv'))) {
        event.preventDefault();
        window.history.back();
        return;
      }

      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;

      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const items = Array.from(document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null
      );
      if (!items.length) return;

      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isTv = document.documentElement.classList.contains('is-tv');
      const scrollBehavior: ScrollBehavior = prefersReduced || isTv ? 'auto' : 'smooth';

      if (!active || !items.includes(active)) {
        const first = items.find((el) => el.closest('main')) ?? items[0];
        first?.focus({ preventScroll: true });
        first?.scrollIntoView({ behavior: scrollBehavior, block: 'nearest', inline: 'center' });
        return;
      }

      const origin = active.getBoundingClientRect();
      const ox = origin.left + origin.width / 2;
      const oy = origin.top + origin.height / 2;

      let best: HTMLElement | null = null;
      let bestScore = Number.POSITIVE_INFINITY;

      for (const el of items) {
        if (el === active) continue;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = cx - ox;
        const dy = cy - oy;

        const inDirection =
          (event.key === 'ArrowRight' && dx > 12) ||
          (event.key === 'ArrowLeft' && dx < -12) ||
          (event.key === 'ArrowDown' && dy > 12) ||
          (event.key === 'ArrowUp' && dy < -12);
        if (!inDirection) continue;

        const primary = event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? Math.abs(dx) : Math.abs(dy);
        const cross = event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
        const score = primary + cross * 2.4;

        if (score < bestScore) {
          bestScore = score;
          best = el;
        }
      }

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
