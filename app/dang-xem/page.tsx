'use client';

import { useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Film, Play } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import {
  formatEntryProgress,
  formatWatchTime,
  historySnapshot,
  parseHistorySnapshot,
  pendingHistorySnapshot,
  subscribeHistory,
  watchProgressPercent,
} from '@/lib/watchHistory';

export default function WatchHistoryPage() {
  const snapshot = useSyncExternalStore(subscribeHistory, historySnapshot, pendingHistorySnapshot);
  const isReady = snapshot !== null;
  const entries = parseHistorySnapshot(snapshot);

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6 lg:p-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Phim đang xem</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Vị trí phát được lưu trên thiết bị và đồng bộ khi có kết nối.
        </p>
        <Link href="/tai-khoan" className="inline-flex min-h-11 items-center rounded-xl bg-[var(--bg-control)] px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]">Tài khoản</Link>
      </header>

      {!isReady ? (
        <div role="status" aria-busy="true" className="grid gap-3 lg:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <div
              key={index}
              aria-hidden="true"
              className="flex gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="h-24 w-16 shrink-0 rounded-lg bg-[var(--bg-control)]" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-4 w-3/4 rounded bg-[var(--bg-control)]" />
                <div className="h-3 w-1/2 rounded bg-[var(--bg-control)]" />
              </div>
            </div>
          ))}
          <span className="sr-only">Đang tải lịch sử xem…</span>
        </div>
      ) : entries.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {entries.map((entry) => {
            const percent = watchProgressPercent(entry);
            return (
              <li key={`${entry.source}:${entry.slug}`}>
                <Link
                  href={movieHref(entry, entry.episode, entry.server)}
                  className="group flex gap-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-[0.99]"
                >
                  <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                    {entry.poster ? (
                      <Image
                        src={entry.poster}
                        alt=""
                        width={64}
                        height={96}
                        loading="lazy"
                        unoptimized
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="grid h-full w-full place-items-center bg-[var(--bg-control)]">
                        <Film className="size-5 text-[var(--text-muted)]" aria-hidden="true" />
                      </span>
                    )}
                    {percent !== null && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-1 bg-black/60"
                      >
                        <span
                          className="block h-full bg-[var(--accent)]"
                          style={{ width: `${percent}%` }}
                        />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                    <div className="space-y-1">
                      <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent-soft-text)]">
                        {entry.title}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                        {formatEntryProgress(entry)}
                        {!entry.finished && entry.seconds !== null && entry.duration > 0
                          ? ` / ${formatWatchTime(entry.duration)}`
                          : ''}
                      </p>
                    </div>

                    {percent !== null && (
                      <div
                        aria-label={`Tiến độ ${percent}%`}
                        className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-control)]"
                      >
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    )}

                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-soft-text)]">
                      <Play className="size-3.5 fill-current" aria-hidden="true" />
                      {entry.finished ? 'Xem lại' : 'Xem tiếp'}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm text-[var(--text-secondary)]">
            Bạn chưa xem phim nào trên trình duyệt này.
          </p>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-xl bg-[var(--bg-control)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Khám phá phim
          </Link>
        </div>
      )}
    </main>
  );
}
