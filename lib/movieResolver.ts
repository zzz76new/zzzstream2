import { getMovieDetail, getOPhimDetail, searchKKPhim, searchOPhim } from './api';
import { compactMovieTitle, moviePart } from './movieIdentity';
import type { UnifiedMovie, UnifiedMovieDetail } from '@/types/movie';

type Hint = { originName?: string; year?: string };

export async function resolveMovie(slug: string, hint: Hint) {
  const hinted = Boolean(hint.originName && /^\d{4}$/.test(hint.year ?? ''));
  const title = compactMovieTitle(hint.originName ?? '');
  const part = moviePart({ name: '', originName: hint.originName ?? '', slug }) ?? 1;
  function matches(movie: UnifiedMovie) {
    if (!hinted) return true;
    return [movie.originName, movie.name].some(name => compactMovieTitle(name) === title) &&
      (!movie.year || String(movie.year) === hint.year) && (moviePart(movie) ?? 1) === part;
  }
  function playable(movie: UnifiedMovieDetail | null): movie is UnifiedMovieDetail {
    return !!movie?.episodes.length && matches(movie);
  }

  const direct = await getMovieDetail(slug).catch(() => null);
  if (playable(direct)) return direct;
  const fallback = await getOPhimDetail(slug).catch(() => null);
  if (playable(fallback)) return fallback;
  if (!hinted) return direct ?? fallback;

  // Old saved links may use a different slug for the same title.
  const query = new URLSearchParams({ keyword: hint.originName!, page: '1' }).toString();
  const searches = await Promise.allSettled([searchKKPhim(query), searchOPhim(query)]);
  for (const [index, search] of searches.entries()) {
    if (search.status !== 'fulfilled') continue;
    const detail = index === 0 ? getMovieDetail : getOPhimDetail;
    const candidates = search.value.items.filter(movie => movie.slug !== slug && matches(movie)).slice(0, 2);
    const details = await Promise.all(candidates.map(candidate => detail(candidate.slug).catch(() => null)));
    const match = details.find(playable);
    // Keep the URL/history slug when an alias refers to the same title and season.
    if (match) return { ...match, slug };
  }
  return direct && matches(direct) ? direct : fallback && matches(fallback) ? fallback : null;
}
