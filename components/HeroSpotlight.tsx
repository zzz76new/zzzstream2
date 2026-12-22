'use client';

import { useState, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Info, Pause, Play, RotateCcw } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import type { UnifiedMovie } from '@/types/movie';

interface HeroSpotlightProps {
  movie: UnifiedMovie;
  posterOverride?: string;
  orbitImages?: string[];
}

export default function HeroSpotlight({
  movie,
  posterOverride,
  orbitImages,
}: HeroSpotlightProps) {
  const defaultBackdrop = posterOverride || movie.thumbUrl || movie.posterUrl;
  const scenes = orbitImages?.length ? orbitImages : [];
  const hasOrbit = scenes.length >= 3;

  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [orbitPaused, setOrbitPaused] = useState(false);

  const activeBackdrop = previewSrc || defaultBackdrop;
  const href = movieHref(movie);
  const angleStep = hasOrbit ? 360 / scenes.length : 72;

  return (
    <section
      aria-label="Phim nổi bật"
      className="zzz-hero-spotlight zzz-fade-up relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#0e0e14]"
    >
      <div
        className={`zzz-hero-frame relative w-full ${
          hasOrbit
            ? 'min-h-[380px] sm:min-h-[340px] lg:min-h-[395px]'
            : 'min-h-[215px] sm:min-h-[290px] lg:min-h-[340px]'
        }`}
      >
        {activeBackdrop && (
          <Image
            key={activeBackdrop}
            src={activeBackdrop}
            alt={movie.name}
            fill
            priority
            unoptimized
            sizes="100vw"
            referrerPolicy="no-referrer"
            className={`zzz-hero-image object-cover ${
              posterOverride && !previewSrc ? 'object-[62%_18%] sm:object-[center_18%]' : 'object-center'
            }`}
          />
        )}

        {/* Cinematic dark gradient scrims for crisp readability across Mobile, Desktop & TV */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d0d13] via-[#0d0d13]/68 to-[#0d0d13]/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0b0b11]/95 via-[#0b0b11]/62 to-[#0b0b11]/25"
        />

        <div
          className={`zzz-hero-content relative z-10 flex h-full w-full flex-col justify-between gap-4 p-4 sm:p-7 lg:p-9 ${
            hasOrbit
              ? 'min-h-[380px] sm:min-h-[340px] lg:min-h-[395px] lg:flex-row lg:items-end lg:gap-8'
              : 'min-h-[215px] max-w-2xl justify-end sm:min-h-[290px] lg:min-h-[340px]'
          }`}
        >
          {/* Left column: Metadata, title & primary actions */}
          <div className="zzz-hero-meta order-2 flex max-w-xl flex-col gap-2.5 sm:gap-3 lg:order-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold sm:gap-2 sm:text-xs">
              <span className="rounded-md bg-[var(--accent-solid)] px-2 py-0.5 text-white uppercase tracking-wide shadow-sm">
                Nổi bật
              </span>
              {movie.quality && (
                <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                  {movie.quality}
                </span>
              )}
              {movie.lang && (
                <span className="rounded-md bg-black/65 px-2 py-0.5 text-zinc-100">
                  {movie.lang}
                </span>
              )}
              {movie.year && (
                <span className="rounded-md bg-black/65 px-2 py-0.5 tabular-nums text-zinc-200">
                  {movie.year}
                </span>
              )}
              {movie.episodeCurrent && (
                <span className="hidden rounded-md bg-black/65 px-2 py-0.5 text-zinc-200 sm:inline">
                  {movie.episodeCurrent}
                </span>
              )}
            </div>

            <h2 className="zzz-hero-title text-xl font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] sm:text-3xl lg:text-4xl line-clamp-2">
              {movie.name}
            </h2>

            {movie.originName && (
              <p className="truncate text-xs font-medium text-zinc-200/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)] sm:text-sm">
                {movie.originName}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href={href}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 py-2.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(225,29,72,0.35)] transition-transform duration-150 hover:bg-[var(--accent-solid-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95 sm:text-base"
              >
                <Play className="size-4 fill-current sm:size-5" aria-hidden="true" />
                <span>Xem ngay</span>
              </Link>
              <Link
                href={href}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-black/45 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition-transform duration-150 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95 sm:text-base"
              >
                <Info className="size-4 sm:size-5" aria-hidden="true" />
                <span>Chi tiết</span>
              </Link>
              {previewSrc && (
                <button
                  type="button"
                  onClick={() => setPreviewSrc(null)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-black/55 px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  <span>Poster chính</span>
                </button>
              )}
            </div>
          </div>

          {/* Right column (or top showcase on Mobile): Continuous 3D Circular Orbit Gallery */}
          {hasOrbit && (
            <div className="zzz-orbit-wrapper order-1 flex flex-col items-center justify-center lg:order-2 lg:ml-auto lg:self-center">
              <div
                className="zzz-orbit-stage"
                data-paused={orbitPaused ? 'true' : 'false'}
                aria-label="Vòng xoay 3D các cảnh phim nổi bật"
              >
                <div className="zzz-orbit-glow" aria-hidden="true" />
                <div
                  className="zzz-orbit-ring"
                  style={{ '--orbit-count': scenes.length } as CSSProperties}
                >
                  {scenes.map((src, index) => {
                    const isSelected = previewSrc === src;
                    return (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setPreviewSrc((curr) => (curr === src ? null : src))}
                        aria-label={`Xem trước cảnh ${index + 1} của ${movie.name}`}
                        aria-pressed={isSelected}
                        className={`zzz-orbit-card ${isSelected ? 'is-active' : ''}`}
                        style={
                          {
                            '--orbit-angle': `${index * angleStep}deg`,
                          } as CSSProperties
                        }
                      >
                        <Image
                          src={src}
                          alt={`Cảnh ${index + 1} - ${movie.name}`}
                          fill
                          unoptimized
                          sizes="(max-width: 640px) 136px, 210px"
                          className="object-cover"
                        />
                        <span className="zzz-orbit-card-sheen" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="zzz-orbit-controls mt-2 hidden items-center gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => setOrbitPaused((paused) => !paused)}
                  aria-label={orbitPaused ? 'Tiếp tục xoay vòng ảnh 3D' : 'Tạm dừng xoay vòng ảnh 3D'}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/30 hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                >
                  {orbitPaused ? (
                    <>
                      <Play className="size-3 fill-current" aria-hidden="true" />
                      <span>Tiếp tục xoay</span>
                    </>
                  ) : (
                    <>
                      <Pause className="size-3" aria-hidden="true" />
                      <span>Đang xoay 3D</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
