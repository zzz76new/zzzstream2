import { readDetail, readMovies, record, request } from './shared';

const base = 'https://phim.nguonc.com/api';

export async function search(query: string) {
  const payload = await request(base + '/films/search?' + query);
  const page = record(payload?.paginate);
  return { items: readMovies(payload, 'nguonc'), pagination: { totalPages: Number(page.total_page), currentPage: Number(page.current_page), totalItems: Number(page.total_items) } };
}

export async function detail(slug: string) {
  const payload = await request(base + '/film/' + encodeURIComponent(slug));
  return readDetail(payload, 'nguonc', record(payload?.movie).episodes);
}
