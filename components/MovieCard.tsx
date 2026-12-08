import Image from 'next/image';
import Link from 'next/link';
import type { UnifiedMovie } from '@/types/movie';
import { Film, Play } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';

export default function MovieCard({ movie }: { movie: UnifiedMovie }) {
  const posterSrc = movie.posterUrl || movie.thumbUrl;
  const secondaryText = movie.originName || (movie.year ? String(movie.year) : '');

  return (
    <Link
      href={movieHref(movie)}
      className="group relative flex flex-col w-full min-w-0 bg-[var(--bg-surface)] rounded-xl overflow-hidden border border-[var(--border-subtle)] hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] transition-colors duration-200 active:scale-[0.98]"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900">
        {posterSrc ? <Image
          src={posterSrc}
          alt=""
          loading="lazy"
          fill
          unoptimized
          sizes="(min-width: 1400px) 16vw, (min-width: 1280px) 20vw, (min-width: 768px) 25vw, (min-width: 640px) 33vw, 50vw"
          decoding="async"
          referrerPolicy="no-referrer"
          className="object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105 motion-safe:group-focus-visible:scale-105"
        /> : <Film aria-hidden="true" className="absolute inset-0 m-auto size-8 text-zinc-500" />}

        {/* Subtle bottom scrim for badge contrast & cinematic framing */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
        />

        {/* Hover / Focus Play overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200 flex items-center justify-center"
        >
          <div className="w-12 h-12 rounded-full bg-[var(--accent-solid)] flex items-center justify-center text-white shadow-lg shadow-black/50 scale-90 group-hover:scale-100 group-focus-visible:scale-100 transition-transform duration-200 ease-out">
            <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
          </div>
        </div>

        {/* Quality badge (top-left) */}
        {movie.quality && <div className="absolute inset-x-2 top-2 flex items-center">
          <span className="truncate px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide bg-[var(--accent-solid)] text-white rounded-md">
            {movie.quality}
          </span>
        </div>}

        {/* Language & Year metadata (bottom-left inside poster) */}
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1.5">
          {movie.lang && <span className="min-w-0 truncate rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-zinc-100 backdrop-blur-sm" title={movie.lang}>
            {movie.lang}
          </span>}
          {movie.year && (
            <span className="ml-auto px-1.5 py-0.5 text-[11px] font-medium tabular-nums bg-black/75 text-zinc-100 rounded-md shrink-0">
              {movie.year}
            </span>
          )}
        </div>
      </div>

      <div className="p-2.5 sm:p-3 flex flex-col gap-1">
        <h3 className="text-[13px] sm:text-sm font-semibold leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent-soft-text)] group-focus-visible:text-[var(--accent-soft-text)] line-clamp-2 h-[2lh] transition-colors">
          {movie.name}
        </h3>
        {secondaryText && (
          <p className="text-xs text-[var(--text-muted)] truncate leading-tight">
            {secondaryText}
          </p>
        )}
      </div>
    </Link>
  );
}
