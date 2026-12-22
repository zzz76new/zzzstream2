
import { episodeKey } from './movieIdentity';
import type { MovieSource } from '@/types/movie';

export const syncAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const syncCodeLength = 24;
export const syncBatchSize = 8;
export const syncHistoryLimit = 100;
export const syncBodyLimit = 48 * 1024;

export function normalizeSyncCode(value: string) {
  return value.toUpperCase().replace(/[\s-]/g, '');
}

export function isSyncCode(value: unknown): value is string {
  return typeof value === 'string' && value.length === syncCodeLength && [...value].every(char => syncAlphabet.includes(char));
}

export interface WatchTarget {
  source: MovieSource;
  slug: string;
  title: string;
  originName?: string;
  year?: string | number;
  poster: string;
  episode: string;
  episodeName: string;
  server?: string;
}

export interface SyncEntry extends WatchTarget {
  seconds: number | null;
  duration: number;
  finished: boolean;
  updatedAt: number;
}

export function watchIdentity(target: Pick<WatchTarget, 'slug' | 'episode' | 'episodeName'>) {
  const name = episodeKey(target.episodeName);
  const slug = episodeKey(target.episode);
  const number = /^\d+$/.test(name) ? name : /^\d+$/.test(slug) ? slug : name || slug;
  return JSON.stringify([target.slug, number]);
}

function validText(value: unknown, max: number, allowEmpty = false): value is string {
  return typeof value === 'string' && value.length <= max && (allowEmpty || Boolean(value.trim()));
}

function validNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

export function parseSyncEntry(value: unknown, now = Date.now()): SyncEntry | null {
  if (!value || typeof value !== 'object') return null;
  const e = value as Partial<SyncEntry>;
  if (
    (e.source !== 'kkphim' && e.source !== 'nguonc' && e.source !== 'ophim') || !validText(e.slug, 200) ||
    !/^[\p{L}\p{N}_-]+$/u.test(e.slug) || !validText(e.title, 240) ||
    !validText(e.episode, 160) || !validText(e.episodeName, 160) ||
    !validText(e.poster, 700, true) || (e.poster && !/^https?:\/\//i.test(e.poster)) ||
    (e.server !== undefined && !validText(e.server, 120)) ||
    (e.originName !== undefined && !validText(e.originName, 240, true)) ||
    (e.year !== undefined && !(validNumber(e.year, 0, 9999) || validText(e.year, 12, true))) ||
    (e.seconds !== null && !validNumber(e.seconds, 0, 604800)) ||
    !validNumber(e.duration, 0, 604800) || !validNumber(e.updatedAt, 1, now + 300_000) ||
    typeof e.finished !== 'boolean'
  ) return null;

  const { source, slug, title, originName, year, poster, episode, episodeName, server, seconds, duration, finished, updatedAt } = e;
  return { source, slug, title, originName, year, poster, episode, episodeName, server, seconds, duration, finished, updatedAt };
}
