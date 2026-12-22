import Image from 'next/image';
import Link from 'next/link';
import { Info, Play } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import type { UnifiedMovie } from '@/types/movie';

export default function HeroSpotlight({ movie }: { movie: UnifiedMovie }) {
  const backdrop = movie.thumbUrl || movie.posterUrl;
  const href = movieHref(movie);

  return (
    <section
      aria-label="Phim nổi bật"
      className="zzz-hero-spotlight zzz-fade-up relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#0e0e14]"
    >
      <div className="zzz-hero-frame relative min-h-[215px] w-full sm:min-h-[290px] lg:min-h-[340px]">
        {backdrop && (
          <Image
            src={backdrop}
            alt=""
            fill
            priority
            unoptimized
            sizes="100vw"
            referrerPolicy="no-referrer"
            className="zzz-hero-image object-cover object-top"
          />
        )}

        {/* Cinematic dark gradient scrims for crisp contrast across Mobile, Desktop & TV */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#131319] via-[#131319]/65 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0e0e14]/95 via-[#0e0e14]/55 to-transparent"
        />

        <div className="zzz-hero-content relative z-10 flex h-full min-h-[215px] max-w-2xl flex-col justify-end gap-2.5 p-4 sm:min-h-[290px] sm:gap-3.5 sm:p-7 lg:min-h-[340px] lg:p-10">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold sm:gap-2 sm:text-xs">
            <span className="rounded-md bg-[var(--accent-solid)] px-2 py-0.5 text-white uppercase tracking-wide">
              Nổi bật
            </span>
            {movie.quality && (
              <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                {movie.quality}
              </span>
            )}
            {movie.lang && (
              <span className="rounded-md bg-black/60 px-2 py-0.5 text-zinc-100">
                {movie.lang}
              </span>
            )}
            {movie.year && (
              <span className="rounded-md bg-black/60 px-2 py-0.5 tabular-nums text-zinc-200">
                {movie.year}
              </span>
            )}
            {movie.episodeCurrent && (
              <span className="hidden rounded-md bg-black/60 px-2 py-0.5 text-zinc-200 sm:inline">
                {movie.episodeCurrent}
              </span>
            )}
          </div>

          <h2 className="zzz-hero-title text-xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl lg:text-4xl line-clamp-2">
            {movie.name}
          </h2>

          {movie.originName && (
            <p className="text-xs font-medium text-zinc-300 sm:text-sm truncate">
              {movie.originName}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href={href}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-2.5 text-sm font-bold text-white transition-transform duration-150 hover:bg-[var(--accent-solid-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95 sm:text-base"
            >
              <Play className="size-4 fill-current sm:size-5" aria-hidden="true" />
              <span>Xem ngay</span>
            </Link>
            <Link
              href={href}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition-transform duration-150 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95 sm:text-base"
            >
              <Info className="size-4 sm:size-5" aria-hidden="true" />
              <span>Chi tiết</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
