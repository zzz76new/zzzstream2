import { unstable_cache } from 'next/cache';
import type { MovieSource, UnifiedMovie } from '@/types/movie';
import * as kkphim from './providers/kkphim';
import * as nguonc from './providers/nguonc';
import { fold, moviePart, movieSeriesTitle, uniqueMovies } from './movieIdentity';
export { MovieProviderError } from './providers/shared';

const providers = { kkphim, nguonc };
export const getMovies = unstable_cache((type = 'phim-moi-cap-nhat', page = 1) => kkphim.catalog(type, page), ['catalog-v2'], { revalidate: 300 });
export const getSearchFromProvider = unstable_cache((source: MovieSource, query: string) => providers[source].search(query), ['search-v3'], { revalidate: 60 });
export const getMovieDetail = unstable_cache((slug: string, source: MovieSource = 'kkphim') => providers[source].detail(slug), ['detail-v2'], { revalidate: 120 });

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

  const primary = new URLSearchParams({ keyword: term, page: String(page), limit: String(Math.max(24, limit)) });
  if (category) primary.set('category', category);
  if (year) primary.set('year', year);
  if (lang) primary.set('sort_lang', lang);

  const fallback = new URLSearchParams({ keyword: term, page: String(page) });
  const [first, second] = await Promise.allSettled([
    getSearchFromProvider('kkphim', primary.toString()),
    getSearchFromProvider('nguonc', fallback.toString()),
  ]);
  if (first.status === 'rejected' && second.status === 'rejected') throw first.reason;
  const primaryItems = first.status === 'fulfilled' ? first.value.items : [];
  const secondaryItems = second.status === 'fulfilled' ? second.value.items.filter(movie =>
    (!year || String(movie.year) === year) &&
    (!lang || fold(movie.lang).includes(fold(lang))) &&
    (!category || movie.category?.some(name => fold(name) === fold(category)))
  ) : [];

  const items = uniqueMovies([...primaryItems, ...secondaryItems]);
  const matchedTerm = fold(term);
  items.sort((left, right) => searchRank(right, matchedTerm) - searchRank(left, matchedTerm));
  return {
    items,
    page,
    totalPages: Math.max(1, ...[first, second].map(result =>
      result.status === 'fulfilled' ? Number(result.value.pagination.totalPages) || 1 : 1)),
    totalItems: items.length,
    source: primaryItems.length ? 'kkphim' : 'nguonc',
    hasActiveFilters,
  };
}

function searchRank(movie: UnifiedMovie, term: string) {
  const names = [movie.name, movie.originName].map(fold);
  if (names.includes(term)) return 3;
  if (names.some(name => movieSeriesTitle(name) === term)) return 2;
  return names.some(name => name.startsWith(term)) ? 1 : 0;
}

export async function searchMovies(keyword: string, limit = 24): Promise<UnifiedMovie[]> {
  const result = await searchMoviesFiltered(keyword, { limit });
  return result.items.slice(0, limit);
}

export async function findMovieParts(movie: UnifiedMovie) {
  const terms = [...new Set([movie.name, movie.originName].map(title =>
    title.replace(/(?:^|[\s(:–-])(?:phần|mùa|season|part|s)\s*\d+\)?/giu, ' ').trim().replace(/(?<=\p{L}) +(?:[2-9]|[1-9][0-9])$/u, '')
  ).filter(Boolean))];
  const titles = new Set(terms.map(movieSeriesTitle));
  const results = await Promise.allSettled(terms.map(term => searchMoviesFiltered(term)));
  const currentPart = moviePart(movie) ?? 1;
  const parts = new Map([[currentPart, movie]]);
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const item of result.value.items) {
      const part = moviePart(item) ?? 1;
      if (parts.has(part)) continue;
      if (![item.name, item.originName].some(title => title && titles.has(movieSeriesTitle(title)))) continue;
      if (moviePart(item) === undefined && currentPart > 1 && !titles.has(fold(item.name)) && !titles.has(fold(item.originName))) continue;
      parts.set(part, item);
    }
  }
  return parts.size > 1 ? [...parts.entries()].sort(([a], [b]) => a - b) : [];
}
