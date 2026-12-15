import { unstable_cache } from 'next/cache';
import type { MovieSource, UnifiedMovie } from '@/types/movie';
import * as kkphim from './providers/kkphim';
import * as nguonc from './providers/nguonc';
import { compactMovieTitle, fold, moviePart, movieSeriesTitle, uniqueMovies } from './movieIdentity';
export { MovieProviderError } from './providers/shared';

const providers = { kkphim, nguonc };
const getCatalogFromProvider = unstable_cache(
  (source: MovieSource, type: string, page: number) => providers[source].catalog(type, page),
  ['catalog-provider-v2'],
  { revalidate: 300 },
);

export async function getMovies(type = 'phim-moi-cap-nhat', page = 1) {
  const [first, second] = await Promise.allSettled([
    getCatalogFromProvider('kkphim', type, page),
    getCatalogFromProvider('nguonc', type, page),
  ]);
  if (first.status === 'rejected' && second.status === 'rejected') throw first.reason;
  const primary = first.status === 'fulfilled' ? first.value : [];
  const secondary = second.status === 'fulfilled' ? second.value : [];
  const merged: UnifiedMovie[] = [];
  // Alternate sources so a one-page shelf shows updates from both.
  for (let index = 0; index < Math.max(primary.length, secondary.length); index++) {
    if (primary[index]) merged.push(primary[index]);
    if (secondary[index]) merged.push(secondary[index]);
  }
  return uniqueMovies(merged);
}
export const getSearchFromProvider = unstable_cache((source: MovieSource, query: string) => providers[source].search(query), ['search-v6'], { revalidate: 60 });
export const getMovieDetail = unstable_cache((slug: string, source: MovieSource = 'kkphim') => providers[source].detail(slug), ['detail-v3'], { revalidate: 120 });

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
  const rawTerm = keyword.trim();
  const directSlug = nguoncMovieSlug(rawTerm);
  const term = directSlug ? directSlug.replaceAll('-', ' ') : rawTerm;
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
  const slug = fold(term).replaceAll(' ', '-');
  const directLookup = page === 1 && !hasActiveFilters && (directSlug || options.limit === undefined || /-(?:phan|season|part)-\d+$/.test(slug));
  const [first, second, direct] = await Promise.allSettled([
    getSearchFromProvider('kkphim', primary.toString()),
    getSearchFromProvider('nguonc', fallback.toString()),
    directLookup && slug.length >= 4 ? findNguonCBySlug(directSlug || slug, !directSlug) : Promise.resolve([]),
  ]);
  const directItems = direct.status === 'fulfilled' ? direct.value : [];
  if (first.status === 'rejected' && second.status === 'rejected' && !directItems.length) throw first.reason;
  const primaryItems = first.status === 'fulfilled' ? first.value.items : [];
  const secondaryItems = second.status === 'fulfilled' ? second.value.items.filter(movie =>
    (!year || String(movie.year) === year) &&
    (!lang || fold(movie.lang).includes(fold(lang))) &&
    (!category || movie.category?.some(name => fold(name) === fold(category)))
  ) : [];

  const items = uniqueMovies([...(directSlug ? directItems : primaryItems), ...secondaryItems, ...(directSlug ? primaryItems : directItems)]);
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

function nguoncMovieSlug(value: string) {
  const match = /^https?:\/\/phim\.nguonc\.com\/phim\/([a-z0-9-]+)\/?(?:[?#].*)?$/i.exec(value);
  return match?.[1]?.toLowerCase();
}

async function findNguonCBySlug(slug: string, includeFirstPart: boolean) {
  if (!/^[a-z0-9-]{4,150}$/.test(slug)) return [];
  const candidates = new Set([slug]);
  if (includeFirstPart && !/-(?:phan|mua|season|part)-\d+$/.test(slug)) {
    candidates.add(slug + '-phan-1');
  }
  const results = await Promise.allSettled([...candidates].map(candidate => getMovieDetail(candidate, 'nguonc')));
  return results.flatMap(result => {
    if (result.status !== 'fulfilled' || !result.value?.episodes.length) return [];
    const movie = result.value;
    return [{
      id: movie.id, name: movie.name, originName: movie.originName, slug: movie.slug,
      posterUrl: movie.posterUrl, thumbUrl: movie.thumbUrl, year: movie.year,
      quality: movie.quality, lang: movie.lang, source: movie.source, episodeCurrent: movie.episodeCurrent,
    }];
  });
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
