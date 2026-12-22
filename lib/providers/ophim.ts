import { readDetail, readMovies, record, request, string } from './shared';

const base = 'https://ophim1.com/v1/api';

export async function search(query: string) {
  const params = new URLSearchParams(query);
  // OPhim versions expose these filters under different parameter names.
  for (const [key, alias] of [['category', 'filterCategory'], ['country', 'filterCountry'], ['year', 'filterYear']]) {
    const value = params.get(key);
    if (value) params.set(alias, value);
  }
  const payload = await request(`${base}/tim-kiem?${params}`);
  return { items: readMovies(payload, 'ophim'), pagination: record(record(record(payload?.data).params).pagination) };
}

export async function detail(slug: string) {
  const payload = await request(`${base}/phim/${encodeURIComponent(slug)}`);
  if (!payload) return null;
  const data = record(payload.data);
  const movie = record(data.item ?? payload.movie ?? data.movie);
  const groups = movie.episodes ?? payload.episodes ?? data.episodes;
  const cdn = string(data.APP_DOMAIN_CDN_IMAGE) || 'https://img.ophim.live';
  const imageBase = `${cdn.replace(/\/$/, '').replace(/\/uploads\/movies$/, '')}/uploads/movies/`;
  return readDetail({ ...payload, movie }, 'ophim', groups, imageBase);
}
