import { getMovieDetail, searchKKPhim } from './api';
import { compactMovieTitle, moviePart } from './movieIdentity';

type Hint = { originName?: string; year?: string };

export async function resolveMovie(slug: string, hint: Hint) {
  const direct = await getMovieDetail(slug).catch(() => null);
  if (direct?.episodes.length || !hint.originName || !/^\d{4}$/.test(hint.year ?? '')) return direct;

  // Old saved links may use a different slug for the same title.
  const keyword = hint.originName;
  const title = compactMovieTitle(keyword);
  const part = moviePart({ name: '', originName: keyword, slug }) ?? 1;
  const search = await searchKKPhim(new URLSearchParams({ keyword, page: '1' }).toString()).catch(() => null);
  const candidates = search?.items.filter(movie =>
    compactMovieTitle(movie.originName) === title && (!movie.year || String(movie.year) === hint.year),
  ) ?? [];
  for (const candidate of candidates) {
    const movie = await getMovieDetail(candidate.slug).catch(() => null);
    if (movie?.episodes.length && (moviePart(movie) ?? 1) === part &&
      compactMovieTitle(movie.originName) === title && String(movie.year) === hint.year) return movie;
  }
  return direct;
}
