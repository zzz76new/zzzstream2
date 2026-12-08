'use client';

import { useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Film, Play } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import { emptyHistorySnapshot, formatWatchTime, historySnapshot, subscribeHistory, type WatchEntry } from '@/lib/watchHistory';

export default function WatchHistoryPage() {
  const snapshot = useSyncExternalStore(subscribeHistory, historySnapshot, emptyHistorySnapshot);
  const entries = JSON.parse(snapshot) as WatchEntry[];

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">Phim đã xem</h1>
        <p className="text-sm text-[var(--text-secondary)]">Vị trí phát được lưu trong trình duyệt này.</p>
      </header>
      {entries.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {entries.map((entry) => (
            <li key={entry.source + ':' + entry.slug}>
              <Link href={movieHref(entry, entry.episode)}
                className="flex gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 hover:bg-[var(--bg-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]">
                {entry.poster ? (
                  <Image src={entry.poster} alt="" width={64} height={96} unoptimized className="h-24 w-16 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="grid h-24 w-16 shrink-0 place-items-center rounded-lg bg-[var(--bg-control)]">
                    <Film className="size-5" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="line-clamp-2 text-sm font-semibold">{entry.title}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {entry.episodeName} · {entry.finished ? 'Đã xem hết' : entry.seconds === null ? 'Chưa có mốc thời gian' : formatWatchTime(entry.seconds)}
                    {!entry.finished && entry.duration > 0 ? ` / ${formatWatchTime(entry.duration)}` : ''}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-soft-text)]">
                    <Play className="size-3.5" aria-hidden="true" />
                    {entry.finished ? 'Xem lại' : 'Xem tiếp'}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <p className="text-sm text-[var(--text-secondary)]">Bạn chưa xem phim nào trên trình duyệt này.</p>
          <Link href="/" className="inline-flex min-h-11 items-center rounded-lg bg-[var(--bg-control)] px-4 text-sm font-semibold focus-visible:outline-2">
            Khám phá phim
          </Link>
        </div>
      )}
    </main>
  );
}
