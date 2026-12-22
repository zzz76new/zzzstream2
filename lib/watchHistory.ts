import { browserAccount } from './browserAccount';
import { watchIdentity, type SyncEntry, type WatchTarget } from './syncProtocol';
export type { WatchTarget } from './syncProtocol';
export type WatchEntry = SyncEntry & { syncRemote?: boolean; openedOnly?: boolean };

export const progressEvent = 'streamx:progress-write';

const legacyPrefix = 'streamx:watch:v1:';
const prefix = 'streamx:watch:v2:';
function activePrefix() {
  const id = browserAccount();
  return id ? 'streamx:watch:account:v1:' + id + ':' : prefix;
}

const changeEvent = 'streamx:watch-change';
const completedPrefix = 'streamx:completed:v1:';

function completedKey(target: Pick<WatchTarget, 'source' | 'slug'>, server?: string) {
  return completedPrefix + (browserAccount() ? browserAccount() + ':' : '') + JSON.stringify([target.source, target.slug, server ?? '']);
}

export function completedEpisodes(target: Pick<WatchTarget, 'source' | 'slug'>, server?: string): string {
  try {
    const value = localStorage.getItem(completedKey(target, server)) ?? '[]';
    return Array.isArray(JSON.parse(value)) ? value : '[]';
  }
  catch { return '[]'; }
}

export function markEpisodeCompleted(target: WatchTarget) {
  try {
    const episodes = JSON.parse(completedEpisodes(target, target.server)) as string[];
    if (!episodes.includes(target.episode)) {
      localStorage.setItem(completedKey(target, target.server), JSON.stringify([...episodes, target.episode]));
      window.dispatchEvent(new Event(changeEvent));
    }
  } catch {
    // Watch history may be unavailable in this browser.
  }
}

export function restartWatchPosition(target: WatchTarget) {
  return writeEntry({ ...target, seconds: null, duration: 0, finished: false, updatedAt: Date.now() });
}

function storageKey(target: Pick<WatchTarget, 'slug' | 'episode' | 'episodeName'>) {
  return activePrefix() + watchIdentity(target);
}

// Older versions kept one record per provider and film. Read both until the episode is saved again.
function readPosition(target: WatchTarget) {
  const candidates = [storageKey(target)];
  if (!browserAccount()) candidates.push(...['kkphim', 'nguonc', 'ophim'].map(id => legacyPrefix + id + ':' + target.slug));
  return candidates.map(key => decodeEntry(localStorage.getItem(key)))
    .filter((entry): entry is WatchEntry => !!entry && storageKey(entry) === storageKey(target))
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

function decodeEntry(value: string | null): WatchEntry | null {
  if (!value) return null;
  try {
    const raw = JSON.parse(value) as Partial<WatchEntry> | null;
    if (
      !raw ||
      (raw.source !== 'kkphim' && raw.source !== 'nguonc' && raw.source !== 'ophim') ||
      typeof raw.slug !== 'string' || !raw.slug.trim() ||
      typeof raw.title !== 'string' || !raw.title.trim() ||
      typeof raw.episode !== 'string' || !raw.episode.trim()
    ) {
      return null;
    }

    const seconds =
      raw.seconds === null || raw.seconds === undefined
        ? null
        : Number.isFinite(raw.seconds) && raw.seconds >= 0
          ? Math.floor(raw.seconds)
          : null;
    const duration =
      typeof raw.duration === 'number' && Number.isFinite(raw.duration) && raw.duration > 0
        ? Math.floor(raw.duration)
        : 0;
    const updatedAt =
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) && raw.updatedAt > 0
        ? raw.updatedAt
        : 0;

    return {
      source: raw.source,
      slug: raw.slug.trim(),
      title: raw.title.trim(),
      originName: typeof raw.originName === 'string' ? raw.originName : undefined,
      year: typeof raw.year === 'number' || typeof raw.year === 'string' ? raw.year : undefined,
      poster: typeof raw.poster === 'string' ? raw.poster : '',
      episode: raw.episode.trim(),
      episodeName: typeof raw.episodeName === 'string' && raw.episodeName.trim() ? raw.episodeName.trim() : raw.episode.trim(),
      server: typeof raw.server === 'string' && raw.server ? raw.server : undefined,
      seconds,
      duration,
      finished: Boolean(raw.finished),
      updatedAt,
      syncRemote: raw.syncRemote === true,
      openedOnly: raw.openedOnly === true,
    };
  } catch {
    return null;
  }
}

export function resumeEntry(target: WatchTarget) {
  try {
    const entry = readPosition(target);
    return entry && !entry.finished ? entry : undefined;
  } catch {
    return undefined;
  }
}

export function resumeSeconds(target: WatchTarget) {
  return resumeEntry(target)?.seconds ?? 0;
}

function writeEntry(entry: WatchEntry, sync = true, notify = true) {
  try {
    localStorage.setItem(storageKey(entry), JSON.stringify(entry));
    if (notify) window.dispatchEvent(new Event(changeEvent));
    if (sync) window.dispatchEvent(new CustomEvent(progressEvent, { detail: entry }));
    return true;
  } catch {
    return false;
  }
}

export function rememberOpenedEpisode(target: WatchTarget) {
  try {
    const previous = readPosition(target);
    if (previous) {
      writeEntry({ ...previous, ...target }, false);
      return;
    }
    writeEntry({ ...target, seconds: null, duration: 0, finished: false, updatedAt: Date.now(), openedOnly: true }, false);
  } catch {
    // Storage is unavailable, but the episode can still play.
  }
}

export function saveWatchPosition(target: WatchTarget, seconds: number, duration: number, finished: boolean) {
  if (!Number.isFinite(seconds) || seconds < 1) return false;
  const safeDuration = Number.isFinite(duration) && duration > 0 ? Math.floor(duration) : 0;
  const isFinished = finished || (safeDuration > 60 && seconds >= safeDuration - 15);
  return writeEntry({
    ...target,
    seconds: Math.floor(seconds),
    duration: safeDuration,
    finished: isFinished,
    updatedAt: Date.now(),
  });
}

export function parseWatchTime(value: string) {
  const match = /^(?:(\d{1,2}):)?(\d{1,4}):([0-5]\d)$/.exec(value.trim());
  if (!match || (match[1] && Number(match[2]) > 59)) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return seconds > 0 ? seconds : null;
}

function historyKeys() {
  return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
    .filter((key): key is string => !!key && (key.startsWith(activePrefix()) || (!browserAccount() && key.startsWith(legacyPrefix))));
}

export function allWatchEntries(): WatchEntry[] {
  return historyKeys().flatMap(key => {
    const entry = decodeEntry(localStorage.getItem(key));
    return entry ? [entry] : [];
  });
}

export function mergeSyncedHistory(entries: SyncEntry[], clearAt: number) {
  removeWatchEntries(entry => entry.updatedAt <= clearAt);
  let changed = false;
  for (const entry of entries) {
    if (entry.updatedAt <= clearAt) continue;
    const local = readPosition(entry);
    // Opening an episode without playing it does not override shared progress.
    if (!local || local.openedOnly || local.updatedAt < entry.updatedAt) {
      changed = writeEntry({ ...entry, syncRemote: true }, false, false) || changed;
    }
  }
  if (changed) window.dispatchEvent(new Event(changeEvent));
}

export function removeWatchEntries(predicate: (entry: WatchEntry) => boolean) {
  let changed = false;
  for (const key of historyKeys()) {
    const entry = decodeEntry(localStorage.getItem(key));
    if (entry && predicate(entry)) {
      localStorage.removeItem(key);
      changed = true;
    }
  }
  if (changed) window.dispatchEvent(new Event(changeEvent));
}

export function historySnapshot(): string {
  try {
    const entries = allWatchEntries();
    // The shelves show the latest episode of each film; individual episode positions stay in storage.
    const films = new Map<string, WatchEntry>();
    for (const entry of entries.sort((a, b) => b.updatedAt - a.updatedAt)) {
      if (!films.has(entry.slug)) films.set(entry.slug, entry);
    }
    return JSON.stringify([...films.values()]);
  } catch {
    return emptyHistorySnapshot();
  }
}

export function pendingHistorySnapshot(): string | null {
  return null;
}

export function emptyHistorySnapshot() {
  return '[]';
}

export function parseHistorySnapshot(snapshot: string | null): WatchEntry[] {
  if (!snapshot) return [];
  try {
    const parsed = JSON.parse(snapshot);
    return Array.isArray(parsed) ? (parsed as WatchEntry[]) : [];
  } catch {
    return [];
  }
}

export function watchProgressPercent(entry: WatchEntry): number | null {
  if (entry.finished) return 100;
  if (entry.seconds !== null && entry.seconds > 0 && entry.duration > 0) {
    return Math.min(100, Math.max(2, Math.round((entry.seconds / entry.duration) * 100)));
  }
  return null;
}

export function formatEntryProgress(entry: WatchEntry): string {
  const ep = entry.episodeName || entry.episode;
  if (entry.finished) return ep ? `${ep} · Đã xem hết` : 'Đã xem hết';
  if (entry.seconds !== null && entry.seconds > 0) {
    return ep ? `${ep} · ${formatWatchTime(entry.seconds)}` : formatWatchTime(entry.seconds);
  }
  return ep ? `Đã mở ${ep}` : 'Đã mở phim';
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
