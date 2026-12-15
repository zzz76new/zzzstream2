import Link from 'next/link';
import { findMovieParts } from '@/lib/api';
import { moviePart } from '@/lib/movieIdentity';
import { movieHref } from '@/lib/movieLinks';
import type { UnifiedMovie } from '@/types/movie';

export default async function MovieParts({ movie }: { movie: UnifiedMovie }) {
  const parts = await findMovieParts(movie);
  if (!parts.length) return null;
  const currentPart = moviePart(movie) ?? 1;
  return (
    <nav aria-label="Chọn phần phim" className="space-y-2">
      <h2 className="font-bold">Chọn phần phim</h2>
      <div className="flex flex-wrap gap-2">
        {parts.map(([part, item]) => (
          <Link key={part} href={movieHref(item)} aria-current={part === currentPart ? 'page' : undefined}
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-control)] px-4 text-sm font-semibold hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] aria-[current=page]:bg-[var(--accent-solid)] aria-[current=page]:text-white">
            Phần {part}
          </Link>
        ))}
      </div>
    </nav>
  );
}
