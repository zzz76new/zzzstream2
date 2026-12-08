import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getMovieDetail } from '@/lib/api';
import { movieHref } from '@/lib/movieLinks';
import WatchClient from './WatchClient';

export default async function WatchPage({ params, searchParams }: {
  params: Promise<{ slug: string; tap: string }>;
  searchParams: Promise<{ source?: string }>;
}) {
  const [{ slug, tap }, { source }] = await Promise.all([params, searchParams]);
  const movie = await getMovieDetail(slug, source === 'nguonc' ? 'nguonc' : 'kkphim')
    .catch(() => undefined);
  if (movie === undefined) {
    return (
      <main className="mx-auto max-w-6xl p-4 sm:p-8">
        <div role="alert" className="rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] p-5 space-y-3">
          <p className="text-sm font-medium text-[var(--accent-soft-text)]">
            Tạm thời không tải được tập phim từ nguồn phát.
          </p>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Về trang chủ
          </Link>
        </div>
      </main>
    );
  }
  if (!movie) notFound();

  const episodes = movie.episodes.flatMap((server) => server.items);
  const sources = episodes.filter((episode) => episode.slug === tap || episode.name === tap);
  const episode = sources[0];
  if (!episode) notFound();

  const uniqueEpisodes = [...new Map(episodes.map((item) => [item.slug, item])).values()];
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="space-y-2">
        <Link
          href={movieHref(movie)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Quay lại chi tiết phim</span>
        </Link>
        <h1 className="break-words text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
          {movie.name} · {episode.name || episode.slug}
        </h1>
      </div>

      <WatchClient
        key={`${movie.source}:${movie.slug}:${episode.slug}`}
        sources={sources}
        target={{
          source: movie.source ?? 'kkphim',
          slug: movie.slug,
          title: movie.name,
          poster: movie.posterUrl || movie.thumbUrl,
          episode: episode.slug,
          episodeName: episode.name || episode.slug,
        }}
      />

      <section className="space-y-3">
        <h2 className="text-base font-bold text-[var(--text-primary)]">Chọn tập phim</h2>
        <nav aria-label="Chọn tập phim" className="flex flex-wrap gap-2">
          {uniqueEpisodes.map((item) => (
            <Link
              key={item.slug}
              href={movieHref(movie, item.slug)}
              aria-current={item.slug === episode.slug ? 'page' : undefined}
              className="inline-flex min-h-11 min-w-[44px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-control)] px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--bg-control-hover)] aria-[current=page]:border-transparent aria-[current=page]:bg-[var(--accent-solid)] aria-[current=page]:text-white aria-[current=page]:font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {item.name || item.slug}
            </Link>
          ))}
        </nav>
      </section>
    </main>
  );
}
