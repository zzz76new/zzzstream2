import type { MovieSource } from '@/types/movie';

export interface WatchTarget {
  source: MovieSource;
  slug: string;
  title: string;
  poster: string;
  episode: string;
  episodeName: string;
}

export interface WatchEntry extends WatchTarget {
  seconds: number | null;
  duration: number;
  finished: boolean;
  updatedAt: number;
}

const prefix = 'streamx:watch:v1:';
const changeEvent = 'streamx:watch-change';

function storageKey(target: Pick<WatchTarget, 'source' | 'slug'>) {
  return prefix + target.source + ':' + target.slug;
}

function decodeEntry(value: string | null) {
  if (!value) return null;
  try {
    const entry = JSON.parse(value) as WatchEntry | null;
    if (entry && (entry.source === 'kkphim' || entry.source === 'nguonc')
      && typeof entry.slug === 'string' && typeof entry.title === 'string'
      && typeof entry.poster === 'string' && typeof entry.episode === 'string'
      && typeof entry.episodeName === 'string'
      && (entry.seconds === null || (Number.isFinite(entry.seconds) && entry.seconds >= 0))
      && Number.isFinite(entry.duration) && entry.duration >= 0
      && Number.isFinite(entry.updatedAt) && typeof entry.finished === 'boolean') return entry;
  } catch {
    return null;
  }
  return null;
}

export function resumeSeconds(target: WatchTarget) {
  try {
    const entry = decodeEntry(localStorage.getItem(storageKey(target)));
    return entry?.episode === target.episode && !entry.finished ? entry.seconds ?? 0 : 0;
  } catch {
    return 0;
  }
}

function writeEntry(entry: WatchEntry) {
  try {
    localStorage.setItem(storageKey(entry), JSON.stringify(entry));
    window.dispatchEvent(new Event(changeEvent));
    return true;
  } catch {
    return false;
  }
}

export function rememberOpenedEpisode(target: WatchTarget) {
  try {
    const previous = decodeEntry(localStorage.getItem(storageKey(target)));
    if (previous?.episode === target.episode) {
      writeEntry({ ...previous, ...target, updatedAt: Date.now() });
      return;
    }
    writeEntry({ ...target, seconds: null, duration: 0, finished: false, updatedAt: Date.now() });
  } catch {
    // Storage is unavailable, but the episode can still play.
  }
}

export function saveWatchPosition(target: WatchTarget, seconds: number, duration: number, finished: boolean) {
  if (!Number.isFinite(seconds) || seconds < 1) return false;
  return writeEntry({
    ...target,
    seconds: Math.floor(seconds),
    duration: Number.isFinite(duration) && duration > 0 ? Math.floor(duration) : 0,
    finished,
    updatedAt: Date.now(),
  });
}

export function parseWatchTime(value: string) {
  const match = /^(?:(\d{1,2}):)?(\d{1,4}):([0-5]\d)$/.exec(value.trim());
  if (!match || (match[1] && Number(match[2]) > 59)) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return seconds > 0 ? seconds : null;
}

export function historySnapshot() {
  try {
    const entries: WatchEntry[] = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) {
        const entry = decodeEntry(localStorage.getItem(key));
        if (entry) entries.push(entry);
      }
    }
    return JSON.stringify(entries.sort((a, b) => b.updatedAt - a.updatedAt));
  } catch {
    return emptyHistorySnapshot();
  }
}

export function emptyHistorySnapshot() {
  return '[]';
}

export function subscribeHistory(onChange: () => void) {
  window.addEventListener(changeEvent, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function formatWatchTime(seconds: number) {
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const remainder = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}` : `${minutes}:${remainder}`;
}
