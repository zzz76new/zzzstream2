import type { UnifiedMovie } from '@/types/movie';

export function movieHref(movie: Pick<UnifiedMovie, 'slug' | 'source'> & Partial<Pick<UnifiedMovie, 'originName' | 'year'>>, episode?: string, server?: string) {
  const slug = encodeURIComponent(movie.slug);
  const path = episode ? `/xem-phim/${slug}/${encodeURIComponent(episode)}` : `/phim/${slug}`;
  const query = new URLSearchParams();
  if (movie.source === 'nguonc') query.set('source', 'nguonc');
  if (movie.originName && movie.year) {
    query.set('original', movie.originName);
    query.set('year', String(movie.year));
  }
  if (episode && server) query.set('server', server);
  return query.size ? `${path}?${query}` : path;
}
