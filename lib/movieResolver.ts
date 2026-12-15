import { getMovieDetail, getSearchFromProvider } from './api';
import { fold, moviePart } from './movieIdentity';
import type { MovieSource, UnifiedMovieDetail } from '@/types/movie';

type Hint = { originName?: string; year?: string | number; name?: string; slug?: string };
export type MovieChoice = { movie: UnifiedMovieDetail | null; reason: string };

async function lookup(slug: string, source: MovieSource): Promise<MovieChoice> {
  try {
    const movie = await getMovieDetail(slug, source);
    return { movie, reason: movie ? 'Chưa có tập phát được' : 'Chưa có phim này' };
  } catch {
    return { movie: null, reason: 'Máy chủ tạm thời chưa phản hồi' };
  }
}

async function match(source: MovieSource, direct: MovieChoice, hint: Hint): Promise<MovieChoice> {
  if (direct.movie || typeof hint.originName !== 'string' || !hint.originName || !/^\d{4}$/.test(String(hint.year))) return direct;
  try {
    const keyword = hint.originName;
    const part = moviePart({ name: hint.name ?? '', slug: hint.slug ?? '', originName: keyword });
    const { items } = await getSearchFromProvider(source, new URLSearchParams({ keyword, page: '1' }).toString());
    const candidates = items.filter(item => fold(item.originName) === fold(keyword) && (!item.year || String(item.year) === String(hint.year)));
    // Search cards can omit the release year. Verify it against the detail response.
    for (const item of candidates) {
      const candidate = await lookup(item.slug, source);
      if (candidate.movie && (moviePart(candidate.movie) ?? 1) === (part ?? 1) && fold(candidate.movie.originName) === fold(keyword) && String(candidate.movie.year) === String(hint.year)) return candidate;
    }
    return direct;
  } catch {
    return { movie: null, reason: 'Máy chủ tạm thời chưa phản hồi' };
  }
}

export async function resolveMovies(slug: string, hint: Hint, primary?: UnifiedMovieDetail | null) {
  const [first, second] = await Promise.all([
    primary === undefined ? lookup(slug, 'kkphim') : { movie: primary, reason: primary ? 'Chưa có tập phát được' : 'Chưa có phim này' },
    lookup(slug, 'nguonc'),
  ]);
  const [kkphim, nguonc] = await Promise.all([
    match('kkphim', first, second.movie ?? hint),
    match('nguonc', second, first.movie ?? hint),
  ]);
  return { kkphim, nguonc };
}
