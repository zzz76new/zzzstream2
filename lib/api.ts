import type { MovieSource, UnifiedMovie, UnifiedMovieDetail } from '@/types/movie';

const KKPHIM = 'https://phimapi.com';
const NGUONC = 'https://phim.nguonc.com/api';
const KKPHIM_CDN = 'https://phimimg.com';

type RecordData = Record<string, unknown>;

function record(value: unknown): RecordData {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordData : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function string(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function httpUrl(value: unknown, base?: string): string {
  const path = string(value);
  if (!path) return '';

  try {
    const url = new URL(path, base);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function normalizeMovie(value: unknown, source: MovieSource, imageBase?: string): UnifiedMovie | null {
  const raw = record(value);
  const slug = string(raw.slug);
  const name = string(raw.name);
  if (!slug || !name) return null;

  const year = typeof raw.year === 'number' ? raw.year : string(raw.year);
  return {
    id: string(raw._id) || slug,
    name,
    originName: string(raw.origin_name) || string(raw.original_name),
    slug,
    posterUrl: httpUrl(raw.poster_url, imageBase),
    thumbUrl: httpUrl(raw.thumb_url, imageBase),
    year,
    quality: string(raw.quality),
    lang: string(raw.lang) || string(raw.language),
    source,
    time: string(raw.time),
    episodeCurrent: string(raw.episode_current) || string(raw.current_episode),
  };
}

async function request(url: string): Promise<RecordData | null> {
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(5000),
  });

  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Movie provider HTTP ${response.status}`);
  return record(await response.json());
}

function readMovies(payload: RecordData | null, source: MovieSource): UnifiedMovie[] {
  const data = record(payload?.data);
  const items = [payload?.items, data.items, payload?.data].find(Array.isArray);
  if (!items) throw new Error('Movie provider returned an invalid list');

  const imageBase = source === 'kkphim'
    ? httpUrl(data.APP_DOMAIN_CDN_IMAGE ?? payload?.APP_DOMAIN_CDN_IMAGE) || KKPHIM_CDN
    : undefined;
  return items
    .map((item) => normalizeMovie(item, source, imageBase))
    .filter((movie): movie is UnifiedMovie => movie !== null);
}

export async function getMovies(type = 'phim-moi-cap-nhat', page = 1): Promise<UnifiedMovie[]> {
  const path = type === 'phim-moi-cap-nhat' ? '/danh-sach/phim-moi-cap-nhat'
    : `/v1/api/danh-sach/${encodeURIComponent(type)}`;
  return readMovies(await request(`${KKPHIM}${path}?page=${page}`), 'kkphim');
}

export async function searchMovies(keyword: string, limit = 24): Promise<UnifiedMovie[]> {
  const term = keyword.trim();
  if (!term) return [];

  const primary = new URLSearchParams({ keyword: term, limit: String(limit) });
  const fallback = new URLSearchParams({ keyword: term, page: '1' });
  let primaryAvailable = false;
  try {
    const movies = readMovies(await request(`${KKPHIM}/v1/api/tim-kiem?${primary}`), 'kkphim');
    if (movies.length) return movies;
    primaryAvailable = true;
  } catch {
    // NguonC can still serve search results while KKPhim is unavailable.
  }

  try {
    return readMovies(await request(`${NGUONC}/films/search?${fallback}`), 'nguonc').slice(0, limit);
  } catch (error) {
    if (primaryAvailable) return [];
    throw error;
  }
}

export async function getMovieDetail(slug: string, source: MovieSource = 'kkphim'): Promise<UnifiedMovieDetail | null> {
  const path = encodeURIComponent(slug);
  const isKKPhim = source === 'kkphim';
  const payload = await request(isKKPhim ? `${KKPHIM}/phim/${path}` : `${NGUONC}/film/${path}`);
  if (!payload) return null;

  const raw = record(payload.movie);
  const movie = normalizeMovie(raw, source, isKKPhim ? KKPHIM_CDN : undefined);
  if (!movie) {
    if (payload.status === false || payload.status === 'error') return null;
    throw new Error('Movie provider returned invalid details');
  }

  const episodes = list(isKKPhim ? payload.episodes : raw.episodes).map((value) => {
    const server = record(value);
    const items = list(server.server_data ?? server.items).map((value) => {
      const episode = record(value);
      return {
        name: string(episode.name),
        slug: string(episode.slug),
        embed: httpUrl(episode.link_embed ?? episode.embed),
        m3u8: httpUrl(episode.link_m3u8 ?? episode.m3u8),
      };
    }).filter((episode) => episode.slug && (episode.embed || episode.m3u8));
    return { serverName: string(server.server_name) || 'Nguồn phát', items };
  }).filter((server) => server.items.length);

  return {
    ...movie,
    description: (string(raw.content) || string(raw.description)).replace(/<[^>]*>/g, '').trim(),
    episodes,
  };
}
