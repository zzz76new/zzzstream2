import { unstable_cache } from 'next/cache';
import type { MovieSource, UnifiedMovie } from '@/types/movie';
import * as kkphim from './providers/kkphim';
import * as ophim from './providers/ophim';
import { compactMovieTitle, fold, moviePart, movieSeriesTitle, uniqueMovies } from './movieIdentity';
export { MovieProviderError } from './providers/shared';

export const getMovies = unstable_cache(
  (type = 'phim-moi-cap-nhat', page = 1) => kkphim.catalog(type, page),
  ['kkphim-catalog-v1'], { revalidate: 300 },
);
export const searchKKPhim = unstable_cache(kkphim.search, ['kkphim-search-v1'], { revalidate: 60 });
export const searchOPhim = unstable_cache(ophim.search, ['ophim-search-v1'], { revalidate: 60 });
export const getMovieDetail = unstable_cache(kkphim.detail, ['kkphim-detail-v1'], { revalidate: 120 });
export const getOPhimDetail = unstable_cache(ophim.detail, ['ophim-detail-v1'], { revalidate: 120 });
export const getMovieTaxonomy = unstable_cache(kkphim.taxonomy, ['kkphim-taxonomy-v1'], { revalidate: 86400 });

export interface SearchFilterOptions {
  category?: string;
  country?: string;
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
  const country = options.country?.trim() ?? '';
  const year = options.year?.trim() ?? '';
  const lang = options.lang?.trim() ?? '';
  const hasActiveFilters = Boolean(category || country || year || lang);

  if (!term) {
    return { items: [], page: 1, totalPages: 1, totalItems: 0, source: 'kkphim', hasActiveFilters };
  }

  const primary = new URLSearchParams({ keyword: term, page: String(page), limit: String(limit) });
  if (category) primary.set('category', category);
  if (country) primary.set('country', country);
  if (year) primary.set('year', year);
  if (lang) primary.set('sort_lang', lang);

  function result(matches: UnifiedMovie[], pagination: Record<string, unknown>, source: MovieSource): SearchMoviesResult {
    const items = uniqueMovies(matches);
    const matchedTerm = fold(term);
    items.sort((left, right) => searchRank(right, matchedTerm) - searchRank(left, matchedTerm));
    const pageSize = Number(pagination.totalItemsPerPage) || limit;
    const providerCount = Number(pagination.totalItems);
    const knownCount = Number.isSafeInteger(providerCount) && providerCount >= items.length;
    const pages = Number(pagination.totalPages) || Math.ceil(providerCount / pageSize) || 1;
    const totalPages = Number.isSafeInteger(pages) && pages > 0 ? pages : 1;
    const totalItems = knownCount && (source === 'kkphim' || !hasActiveFilters) ? providerCount : items.length;
    return { items, page, totalPages, totalItems, source, hasActiveFilters };
  }

  let primaryResult: SearchMoviesResult | undefined;
  let primaryError: unknown;
  try {
    const { items, pagination } = await searchKKPhim(primary.toString());
    primaryResult = result(items, pagination, 'kkphim');
    if (items.length || (page > 1 && primaryResult.totalPages > 1)) return primaryResult;
  } catch (error) { primaryError = error; }

  // Never silently broaden a user's filters, even if the backup ignores a query parameter.
  const matchesFilter = (movie: UnifiedMovie) => {
    const slugify = (name: string) => fold(name).replace(/ /g, '-');
    const language = fold(movie.lang).replace(/\s/g, '');
    return (!category || movie.category?.some(name => slugify(name) === category)) &&
      (!country || movie.country?.some(name => slugify(name) === country)) &&
      (!year || String(movie.year) === year) &&
      (!lang || language.includes(fold(lang).replace(/\s/g, '')));
  };
  try {
    const { items, pagination } = await searchOPhim(primary.toString());
    return result(items.filter(matchesFilter), pagination, 'ophim');
  } catch (error) {
    if (primaryResult) return primaryResult;
    throw primaryError ?? error;
  }
}

function searchRank(movie: UnifiedMovie, term: string) {
  const names = [movie.name, movie.originName].map(fold);
  if (names.includes(term) || names.some(name => compactMovieTitle(name) === compactMovieTitle(term))) return 3;
  if (names.some(name => movieSeriesTitle(name) === term)) return 2;
  return names.some(name => name.startsWith(term)) ? 1 : 0;
}

export async function searchMovies(keyword: string, limit = 24): Promise<UnifiedMovie[]> {
  const result = await searchMoviesFiltered(keyword, { limit });
  return result.items.slice(0, limit);
}

function hasMatchingCountry(left: UnifiedMovie, right: UnifiedMovie) {
  if (!left.country?.length || !right.country?.length) return true;
  const rightCountries = new Set(right.country.map(fold));
  return left.country.some(country => rightCountries.has(fold(country)));
}

function partCandidateScore(movie: UnifiedMovie, candidate: UnifiedMovie) {
  let score = 0;
  if (movie.country?.length && candidate.country?.length && hasMatchingCountry(movie, candidate)) score += 4;
  if (moviePart(candidate) !== undefined) score += 2;
  if (candidate.source === movie.source) score += 1;
  return score;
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
      if (part === currentPart) continue;
      if (![item.name, item.originName].some(title => title && titles.has(movieSeriesTitle(title)))) continue;
      if (moviePart(item) === undefined && currentPart > 1 && !titles.has(fold(item.name)) && !titles.has(fold(item.originName))) continue;
      if (!hasMatchingCountry(movie, item)) continue;
      const existing = parts.get(part);
      if (!existing || partCandidateScore(movie, item) > partCandidateScore(movie, existing)) {
        parts.set(part, item);
      }
    }
  }
  return parts.size > 1 ? [...parts.entries()].sort(([a], [b]) => a - b) : [];
}
