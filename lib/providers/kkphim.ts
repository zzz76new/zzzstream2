import { readDetail, readMovies, record, request, requestJson, string, MovieProviderError } from './shared';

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

export async function taxonomy(kind: 'the-loai' | 'quoc-gia') {
  const payload = await requestJson(base + '/' + kind);
  const entries = [payload, record(payload).items, record(record(payload).data).items, record(payload).data].find(Array.isArray);
  if (!entries) throw new MovieProviderError('provider_unavailable', 'Invalid taxonomy response');
  const rows = entries.map(record).map(row => ({ slug: string(row.slug), name: string(row.name) }))
    .filter(row => row.slug && row.name);
  if (!rows.length) throw new MovieProviderError('provider_unavailable', 'Empty taxonomy response');
  return [...new Map(rows.map(row => [row.slug, row])).values()];
}
