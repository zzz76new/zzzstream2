import { readDetail, readMovies, record, request } from './shared';

const base = 'https://phimapi.com';

export async function catalog(type: string, page: number) {
  const path = type === 'phim-moi-cap-nhat' ? '/danh-sach/phim-moi-cap-nhat' : '/v1/api/danh-sach/' + encodeURIComponent(type);
  return readMovies(await request(base + path + '?page=' + page), 'kkphim');
}

export async function search(query: string) {
  const payload = await request(base + '/v1/api/tim-kiem?' + query);
  return { items: readMovies(payload, 'kkphim'), pagination: record(record(record(payload?.data).params).pagination) };
}

export async function detail(slug: string) {
  const payload = await request(base + '/phim/' + encodeURIComponent(slug));
  return readDetail(payload, 'kkphim', payload?.episodes, 'https://phimimg.com');
}
