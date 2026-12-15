import { fallbackDetail, fallbackSearch } from './nguoncFallback';
import { readDetail, readMovies, record, request } from './shared';

const base = 'https://phim.nguonc.com/api';

export async function catalog(type: string, page: number) {
  const path = type === 'phim-moi-cap-nhat' ? '/films/phim-moi-cap-nhat' : '/films/danh-sach/' + encodeURIComponent(type);
  return readMovies(await request(base + path + '?page=' + page), 'nguonc');
}

export async function search(query: string) {
  const params = new URLSearchParams(query);
  const fallback = (params.get('page') ?? '1') === '1' ? fallbackSearch(params.get('keyword') ?? '') : [];
  try {
    const payload = await request(base + '/films/search?' + query);
    const page = record(payload?.paginate);
    const items = readMovies(payload, 'nguonc');
    const seen = new Set(items.map(movie => movie.slug));
    return {
      items: [...items, ...fallback.filter(movie => !seen.has(movie.slug))],
      pagination: { totalPages: Number(page.total_page), currentPage: Number(page.current_page), totalItems: Number(page.total_items) },
    };
  } catch (error) {
    if (!fallback.length) throw error;
    return { items: fallback, pagination: { totalPages: 1, currentPage: 1, totalItems: fallback.length } };
  }
}

export async function detail(slug: string) {
  const fallback = fallbackDetail(slug);
  try {
    const payload = await request(base + '/film/' + encodeURIComponent(slug));
    const movie = readDetail(payload, 'nguonc', record(payload?.movie).episodes);
    return movie?.episodes.length ? movie : fallback ?? movie;
  } catch (error) {
    if (!fallback) throw error;
    return fallback;
  }
}
