'use client';

import { useSyncExternalStore } from 'react';

const preferenceEvent = 'viewer-preference-change';

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(preferenceEvent, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(preferenceEvent, onChange);
  };
}

export function useThemePreference() {
  return useSyncExternalStore(subscribe, () => localStorage.getItem('app_theme'), () => null);
}

export function saveTheme(theme: 'dark' | 'light') {
  localStorage.setItem('app_theme', theme);
  window.dispatchEvent(new Event(preferenceEvent));
}
