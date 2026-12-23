'use client';

import { useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight, Film, Play } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import {
  formatEntryProgress,
  historySnapshot,
  parseHistorySnapshot,
  pendingHistorySnapshot,
  subscribeHistory,
  watchProgressPercent,
} from '@/lib/watchHistory';

export default function ContinueWatchingSection() {
  const snapshot = useSyncExternalStore(subscribeHistory, historySnapshot, pendingHistorySnapshot);
  if (snapshot === null) return null;

  const entries = parseHistorySnapshot(snapshot).slice(0, 5);
  if (!entries.length) return null;

  return (
    <section aria-labelledby="continue-watching-heading" className="zzz-fade-up space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden="true" />
          <h2
            id="continue-watching-heading"
            className="text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl truncate"
          >
            Xem tiếp
          </h2>
        </div>

        <Link
          href="/dang-xem"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-[var(--accent-soft-text)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm transition-colors"
        >
          <span>Xem tất cả</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>

      <div className="streamx-continue-row flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-4 px-4 pb-1 scrollbar-hide sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5">
        {entries.map((entry) => {
          const percent = watchProgressPercent(entry);
          return (
            <Link
              key={`${entry.source}:${entry.slug}`}
              href={movieHref(entry, entry.episode, entry.server)}
              className="movie-card-3d snap-start shrink-0 w-[44vw] max-w-[200px] sm:w-auto sm:max-w-none group relative flex flex-col min-w-0 bg-[var(--bg-surface)] rounded-xl overflow-hidden border border-[var(--border-subtle)] hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] transition-[transform,border-color] duration-150 active:scale-[0.96]"
            >
              <div className="relative aspect-[2/3] w-full overflow-hidden bg-zinc-900">
                {entry.poster ? (
                  <Image
                    src={entry.poster}
                    alt=""
                    loading="lazy"
                    fill
                    unoptimized
                    sizes="(min-width: 1280px) 20vw, (min-width: 768px) 25vw, (min-width: 640px) 33vw, 50vw"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                ) : (
                  <Film aria-hidden="true" className="absolute inset-0 m-auto size-8 text-zinc-500" />
                )}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
                />

                <div
                  aria-hidden="true"
                  className="movie-card-overlay pointer-events-none absolute inset-0 bg-black/45 opacity-0 flex items-center justify-center"
                >
                  <div className="w-11 h-11 rounded-full bg-[var(--accent-solid)] flex items-center justify-center text-white shadow-lg shadow-black/50">
                    <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                  </div>
                </div>

                <div className="absolute bottom-2.5 left-2 right-2 flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-md bg-black/85 px-2 py-0.5 text-[11px] font-semibold text-zinc-100 truncate">
                    <Play className="size-3 shrink-0 fill-current text-[var(--accent)]" aria-hidden="true" />
                    <span className="truncate">{entry.finished ? 'Xem lại' : 'Xem tiếp'}</span>
                  </span>
                </div>

                {percent !== null && (
                  <div
                    aria-label={`Đã xem ${percent}%`}
                    className="absolute inset-x-0 bottom-0 h-1 bg-black/70"
                  >
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="p-2.5 sm:p-3 flex flex-col gap-1">
                <h3 className="text-[13px] sm:text-sm font-semibold leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent-soft-text)] group-focus-visible:text-[var(--accent-soft-text)] line-clamp-2 h-[2lh] transition-colors">
                  {entry.title}
                </h3>
                <p className="text-xs text-[var(--text-muted)] truncate leading-tight tabular-nums">
                  {formatEntryProgress(entry)}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
