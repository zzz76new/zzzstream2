import { unstable_cache } from 'next/cache';
import type { MovieSource, UnifiedMovie, UnifiedMovieDetail } from '@/types/movie';

const KKPHIM = 'https://phimapi.com';
const NGUONC = 'https://phim.nguonc.com/api';
const KKPHIM_CDN = 'https://phimimg.com';

type RecordData = Record<string, unknown>;
type MovieProviderErrorCode = 'provider_timeout' | 'provider_rate_limit' | 'provider_unavailable';

export class MovieProviderError extends Error {
  readonly code: MovieProviderErrorCode;

  constructor(code: MovieProviderErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'MovieProviderError';
    this.code = code;
  }
}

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

function extractNames(value: unknown): string[] | undefined {
  const items = list(value)
    .map((entry) => (typeof entry === 'string' ? entry.trim() : string(record(entry).name)))
    .filter(Boolean);
  return items.length ? items : undefined;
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
    category: extractNames(raw.category),
    country: extractNames(raw.country),
  };
}

async function request(url: string): Promise<RecordData | null> {
  const signal = AbortSignal.timeout(5000);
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
    return record(await response.json());
  } catch (error) {
    if (error instanceof MovieProviderError) throw error;
    const code = signal.aborted ? 'provider_timeout' : 'provider_unavailable';
    throw new MovieProviderError(code, 'Could not read the movie provider response', { cause: error });
  }
}

function readMovies(payload: RecordData | null, source: MovieSource): UnifiedMovie[] {
  const data = record(payload?.data);
  const items = [payload?.items, data.items, payload?.data].find(Array.isArray);
  if (!items || payload?.status === false || payload?.status === 'error') {
    throw new MovieProviderError('provider_unavailable', 'Movie provider returned an invalid list');
  }

  const imageBase = source === 'kkphim'
    ? httpUrl(data.APP_DOMAIN_CDN_IMAGE ?? payload?.APP_DOMAIN_CDN_IMAGE) || KKPHIM_CDN
    : undefined;
  const movies = items
    .map((item) => normalizeMovie(item, source, imageBase))
    .filter((movie): movie is UnifiedMovie => movie !== null);
  if (items.length && !movies.length) {
    throw new MovieProviderError('provider_unavailable', 'Movie provider returned invalid movie entries');
  }
  return movies;
}

// Cache validated data so a failing refresh cannot replace the previous list.
const getCatalogFromProvider = unstable_cache(
  async (type: string, page: number): Promise<UnifiedMovie[]> => {
    const path = type === 'phim-moi-cap-nhat' ? '/danh-sach/phim-moi-cap-nhat'
      : `/v1/api/danh-sach/${encodeURIComponent(type)}`;
    return readMovies(await request(`${KKPHIM}${path}?page=${page}`), 'kkphim');
  },
  ['kkphim-catalog-v1'],
  { revalidate: 300 },
);

export async function getMovies(type = 'phim-moi-cap-nhat', page = 1): Promise<UnifiedMovie[]> {
  return getCatalogFromProvider(type, page);
}

const getSearchFromProvider = unstable_cache(
  async (source: MovieSource, query: string) => {
    const path = source === 'kkphim' ? `${KKPHIM}/v1/api/tim-kiem` : `${NGUONC}/films/search`;
    const payload = await request(`${path}?${query}`);
    return {
      items: readMovies(payload, source),
      pagination: record(record(record(payload?.data).params).pagination),
    };
  },
  ['movie-provider-search-v1'],
  { revalidate: 60 },
);

export interface SearchFilterOptions {
  category?: string;
  year?: string;
  lang?: string;
  page?: number;
  limit?: number;
}

export interface SearchMoviesResult {
  items: UnifiedMovie[];
  page: number;
  totalPages: number;
  totalItems: number;
  source: MovieSource;
  hasActiveFilters: boolean;
}

export async function searchMoviesFiltered(
  keyword: string,
  options: SearchFilterOptions = {}
): Promise<SearchMoviesResult> {
  const term = keyword.trim();
  const page = Number.isInteger(options.page) && (options.page ?? 1) > 0 ? options.page! : 1;
  const limit = options.limit ?? 24;
  const category = options.category?.trim() ?? '';
  const year = options.year?.trim() ?? '';
  const lang = options.lang?.trim() ?? '';
  const hasActiveFilters = Boolean(category || year || lang);

  if (!term) {
    return { items: [], page: 1, totalPages: 1, totalItems: 0, source: 'kkphim', hasActiveFilters };
  }

  const primary = new URLSearchParams({
    keyword: term,
    page: String(page),
    limit: String(limit),
  });
  if (category) primary.set('category', category);
  if (year) primary.set('year', year);
  if (lang) primary.set('sort_lang', lang);

  let primaryAvailable = false;
  try {
    const { items, pagination } = await getSearchFromProvider('kkphim', primary.toString());
    const totalItems = typeof pagination.totalItems === 'number' ? pagination.totalItems : items.length;
    const totalPages = typeof pagination.totalPages === 'number' && pagination.totalPages > 0 ? pagination.totalPages : 1;
    const currentPage = typeof pagination.currentPage === 'number' && pagination.currentPage > 0 ? pagination.currentPage : page;

    if (items.length || hasActiveFilters || page > 1) {
      return { items, page: currentPage, totalPages, totalItems, source: 'kkphim', hasActiveFilters };
    }
    primaryAvailable = true;
  } catch (error) {
    if (hasActiveFilters) throw error;
    // NguonC can still serve unfiltered search results while KKPhim is unavailable.
  }

  try {
    const fallback = new URLSearchParams({ keyword: term, page: String(page) });
    const result = await getSearchFromProvider('nguonc', fallback.toString());
    const items = result.items.slice(0, limit);
    return { items, page, totalPages: 1, totalItems: items.length, source: 'nguonc', hasActiveFilters: false };
  } catch (error) {
    if (primaryAvailable) {
      return { items: [], page: 1, totalPages: 1, totalItems: 0, source: 'kkphim', hasActiveFilters: false };
    }
    throw error;
  }
}

export async function searchMovies(keyword: string, limit = 24): Promise<UnifiedMovie[]> {
  const result = await searchMoviesFiltered(keyword, { limit });
  return result.items;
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
