import { getMovies, searchMoviesFiltered } from '@/lib/api';
import { movieApiError, movieErrorResponse } from '@/lib/movieApiErrors';

const slugPattern = /^[a-z0-9-]{1,80}$/;

function integer(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback;
  if (!/^\d{1,4}$/.test(value)) return null;
  const number = Number(value);
  return number >= 1 && number <= max ? number : null;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const keyword = params.get('keyword');
  const category = params.get('category') || undefined;
  const country = params.get('country') || undefined;
  const year = params.get('year') || undefined;
  const lang = params.get('lang') || undefined;
  const page = integer(params.get('page'), 1, 1000);
  const limit = integer(params.get('limit'), 5, 48);
  if ((keyword?.length ?? 0) > 200 || page === null || limit === null ||
    [category, country, lang].some(value => value && !slugPattern.test(value)) ||
    (year && !/^\d{4}$/.test(year))) return movieErrorResponse('invalid_request');
  try {
    if (keyword !== null) {
      const result = await searchMoviesFiltered(keyword, { category, country, year, lang, page, limit });
      return Response.json({ ...result, items: result.items.slice(0, limit) });
    }

    const lists = await Promise.allSettled([
      getMovies(), getMovies('phim-bo'), getMovies('phim-le'),
    ]);
    const [latest, series, single] = lists;
    if (latest.status === 'rejected' && series.status === 'rejected' && single.status === 'rejected') {
      throw latest.reason;
    }

    const [newMovies, seriesMovies, singleMovies] = lists.map((list) => (
      list.status === 'fulfilled' ? list.value : []
    ));
    const keys = ['newMovies', 'seriesMovies', 'singleMovies'] as const;
    const errors = lists.flatMap((list, index) => {
      if (list.status === 'fulfilled') return [];
      const { code, message } = movieApiError(list.reason);
      return [{ section: keys[index], code, message }];
    });
    return Response.json({ newMovies, seriesMovies, singleMovies, partial: errors.length > 0, errors });
  } catch (error) {
    return movieErrorResponse(movieApiError(error).code);
  }
}
