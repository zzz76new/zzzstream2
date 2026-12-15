import { fallbackDetail, fallbackSearch } from './nguoncFallback';
import { readDetail, readMovies, record, request } from './shared';

const base = 'https://phim.nguonc.com/api';

function mergeBySlug<T extends { slug: string }>(lists: T[][]) {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const items of lists) {
    for (const item of items) {
      if (seen.has(item.slug)) continue;
      seen.add(item.slug);
      merged.push(item);
    }
  }
  return merged;
}

export async function catalog(type: string, page: number) {
  const path = type === 'phim-moi-cap-nhat' ? '/films/phim-moi-cap-nhat' : '/films/danh-sach/' + encodeURIComponent(type);
  const current = Math.max(1, page);
  const firstPage = current * 2 - 1;
  const [first, second] = await Promise.allSettled([
    request(base + path + '?page=' + firstPage),
    request(base + path + '?page=' + (firstPage + 1)),
  ]);
  if (first.status === 'rejected' && second.status === 'rejected') throw first.reason;
  const lists = [first, second]
    .filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof request>>> => result.status === 'fulfilled')
    .map(result => readMovies(result.value, 'nguonc'));
  return mergeBySlug(lists);
}

export async function search(query: string) {
  const params = new URLSearchParams(query);
  const current = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const fallback = current === 1 ? fallbackSearch(params.get('keyword') ?? '') : [];
  const firstPage = current * 2 - 1;
  const firstParams = new URLSearchParams(params);
  firstParams.set('page', String(firstPage));
  const secondParams = new URLSearchParams(params);
  secondParams.set('page', String(firstPage + 1));

  const [first, second] = await Promise.allSettled([
    request(base + '/films/search?' + firstParams.toString()),
    request(base + '/films/search?' + secondParams.toString()),
  ]);

  if (first.status === 'rejected' && second.status === 'rejected') {
    if (!fallback.length) throw first.reason;
    return { items: fallback, pagination: { totalPages: 1, currentPage: 1, totalItems: fallback.length } };
  }

  const primaryPayload = first.status === 'fulfilled' ? first.value : second.status === 'fulfilled' ? second.value : null;
  const page = record(primaryPayload?.paginate);
  const lists = [first, second]
    .filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<typeof request>>> => result.status === 'fulfilled')
    .map(result => readMovies(result.value, 'nguonc'));
  if (fallback.length) lists.push(fallback);

  const items = mergeBySlug(lists);
  return {
    items,
    pagination: {
      totalPages: Math.max(1, Math.ceil((Number(page.total_page) || 1) / 2)),
      currentPage: current,
      totalItems: Number(page.total_items) || items.length,
    },
  };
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
