import type { MovieSource, UnifiedMovie, UnifiedMovieDetail } from '@/types/movie';

export type RecordData = Record<string, unknown>;
type MovieProviderErrorCode = 'provider_timeout' | 'provider_rate_limit' | 'provider_unavailable';

export class MovieProviderError extends Error {
  readonly code: MovieProviderErrorCode;

  constructor(code: MovieProviderErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'MovieProviderError';
    this.code = code;
  }
}

export function record(value: unknown): RecordData {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordData : {};
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function string(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function httpUrl(value: unknown, base?: string): string {
  const path = string(value);
  if (!path) return '';

  try {
    const url = new URL(path, base);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export function extractNames(value: unknown): string[] | undefined {
  const items = list(value)
    .map((entry) => (typeof entry === 'string' ? entry.trim() : string(record(entry).name)))
    .filter(Boolean);
  return items.length ? items : undefined;
}

export function normalizeMovie(value: unknown, source: MovieSource, imageBase?: string): UnifiedMovie | null {
  const raw = record(value);
  const slug = string(raw.slug);
  const name = string(raw.name);
  if (!slug || !name) return null;

  const groups = Object.values(record(raw.category)).map(record);
  const groupNames = (label: string) => extractNames(groups.find(group => string(record(group.group).name) === label)?.list);
  const year = typeof raw.year === 'number' ? raw.year : string(raw.year) || groupNames('Năm')?.[0] || '';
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
    category: extractNames(raw.category) ?? groupNames('Thể loại'),
    country: extractNames(raw.country) ?? groupNames('Quốc gia'),
  };
}

export async function requestJson(url: string): Promise<unknown> {
  const signal = AbortSignal.timeout(8000);
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal,
    });

    if (response.status === 404) return null;
    if (!response.ok) {
      const code = response.status === 429 ? 'provider_rate_limit' : 'provider_unavailable';
      throw new MovieProviderError(code, `Movie provider HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    if (error instanceof MovieProviderError) throw error;
    const code = signal.aborted ? 'provider_timeout' : 'provider_unavailable';
    throw new MovieProviderError(code, 'Could not read the movie provider response', { cause: error });
  }
}

export async function request(url: string): Promise<RecordData | null> {
  const payload = await requestJson(url);
  return payload === null ? null : record(payload);
}

export function readMovies(payload: RecordData | null, source: MovieSource): UnifiedMovie[] {
  const data = record(payload?.data);
  const items = [payload?.items, data.items, payload?.data].find(Array.isArray);
  if (!items || payload?.status === false || payload?.status === 'error') {
    throw new MovieProviderError('provider_unavailable', 'Movie provider returned an invalid list');
  }

  const cdn = httpUrl(data.APP_DOMAIN_CDN_IMAGE ?? payload?.APP_DOMAIN_CDN_IMAGE);
  const imageBase = source === 'ophim'
    ? `${(cdn || 'https://img.ophim.live').replace(/\/$/, '').replace(/\/uploads\/movies$/, '')}/uploads/movies/`
    : source === 'kkphim' ? cdn || 'https://phimimg.com' : undefined;
  const movies = items
    .map((item) => normalizeMovie(item, source, imageBase))
    .filter((movie): movie is UnifiedMovie => movie !== null);
  if (items.length && !movies.length) {
    throw new MovieProviderError('provider_unavailable', 'Movie provider returned invalid movie entries');
  }
  return Array.from(new Map(movies.map(movie => [movie.slug, movie])).values());
}

export function readDetail(payload: RecordData | null, source: MovieSource, groups: unknown, imageBase?: string): UnifiedMovieDetail | null {
  if (!payload) return null;

  const raw = record(payload.movie);
  const movie = normalizeMovie(raw, source, imageBase);
  if (!movie) {
    if (payload.status === false || payload.status === 'error') return null;
    throw new Error('Movie provider returned invalid details');
  }

  const episodes = list(groups).map((value) => {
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
