import type { UnifiedMovie } from '@/types/movie';

export function movieHref(movie: Pick<UnifiedMovie, 'slug' | 'source'>, episode?: string) {
  const slug = encodeURIComponent(movie.slug);
  const path = episode ? `/xem-phim/${slug}/${encodeURIComponent(episode)}` : `/phim/${slug}`;
  return movie.source === 'nguonc' ? `${path}?source=nguonc` : path;
}
