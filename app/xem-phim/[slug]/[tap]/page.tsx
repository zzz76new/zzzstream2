import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getMovieDetail } from '@/lib/api';
import { movieHref } from '@/lib/movieLinks';
import WatchClient from './WatchClient';
import EpisodeList from './EpisodeList';

export default async function WatchPage({ params, searchParams }: {
  params: Promise<{ slug: string; tap: string }>;
  searchParams: Promise<{ source?: string; server?: string | string[] }>;
}) {
  const [{ slug, tap }, { source, server: requestedServer }] = await Promise.all([params, searchParams]);
  const movie = await getMovieDetail(slug, source === 'nguonc' ? 'nguonc' : 'kkphim')
    .catch(() => undefined);
  if (movie === undefined) {
    return (
      <main className="streamx-watch-page mx-auto py-4 sm:py-6 lg:py-8">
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

  const candidates = requestedServer === undefined
    ? movie.episodes
    : movie.episodes.filter((server) => server.serverName === requestedServer);
  const selectedServer = candidates.find(({ items }) => items.some((item) => item.slug === tap))
    ?? candidates.find(({ items }) => items.some((item) => item.name === tap));
  if (!selectedServer) notFound();

  const episodeIndex = selectedServer.items.findIndex((item) => item.slug === tap);
  const currentIndex = episodeIndex >= 0 ? episodeIndex : selectedServer.items.findIndex((item) => item.name === tap);
  const episode = selectedServer.items[currentIndex];
  if (!episode) notFound();

  const sources = candidates.filter(({ serverName }) => serverName === selectedServer.serverName)
    .flatMap(({ items }) => items.filter((item) => item.slug === episode.slug));
  const nextEpisode = selectedServer.items.slice(currentIndex + 1).find((item) => item.slug !== episode.slug);
  return (
    <main className="streamx-watch-page mx-auto space-y-6 py-4 sm:py-6 lg:py-8">
      <div className="space-y-2">
        <Link
          href={movieHref(movie)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Quay lại chi tiết phim</span>
        </Link>
        <h1 className="line-clamp-2 break-words text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
          {movie.name} · {episode.name || episode.slug}
        </h1>
        <p className="text-sm text-[var(--text-muted)]">{selectedServer.serverName}</p>
      </div>

      <WatchClient
        key={`${movie.source}:${movie.slug}:${episode.slug}:${selectedServer.serverName}`}
        sources={sources}
        backHref={movieHref(movie)}
        nextHref={nextEpisode ? movieHref(movie, nextEpisode.slug, selectedServer.serverName) : undefined}
        target={{
          source: movie.source ?? 'kkphim',
          slug: movie.slug,
          title: movie.name,
          poster: movie.posterUrl || movie.thumbUrl,
          episode: episode.slug,
          episodeName: episode.name || episode.slug,
          server: selectedServer.serverName,
        }}
      />

      <EpisodeList key={episode.slug + ':' + movie.episodes.indexOf(selectedServer)}
        movie={{ slug: movie.slug, source: movie.source }}
        groups={movie.episodes.map(({ serverName, items }) => ({ serverName, items: items.map(({ name, slug }) => ({ name, slug })) }))}
        currentGroup={movie.episodes.indexOf(selectedServer)} episode={episode.slug} />
    </main>
  );
}
