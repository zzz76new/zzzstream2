import { type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import { episodeKey, fold } from '@/lib/movieIdentity';
import type { UnifiedMovieDetail } from '@/types/movie';
import MovieUnavailable from '@/components/MovieUnavailable';
import WatchClient from './WatchClient';
import EpisodeList from './EpisodeList';

function language(name: string) {
  const normalized = fold(name);
  if (/\bviet *sub\b/.test(normalized)) return 'vietsub';
  return ['long tieng', 'thuyet minh', 'vietsub'].find(tag => normalized.includes(tag)) ?? normalized;
}

function locate(movie: UnifiedMovieDetail, tap: string, server?: string) {
  const groups = movie.episodes.filter(group => !server || language(group.serverName) === language(server))
    .sort((a, b) => Number(b.serverName === server) - Number(a.serverName === server));
  for (const selectedServer of groups) {
    const currentIndex = selectedServer.items.findIndex(item =>
      [item.slug, item.name].some(value => episodeKey(value) === episodeKey(tap)));
    if (currentIndex >= 0) return { movie, selectedServer, currentIndex, episode: selectedServer.items[currentIndex] };
  }
  return null;
}

export default function ProviderWatch({ movie, tap, server, children }: {
  movie: UnifiedMovieDetail; tap: string; server?: string; children?: ReactNode;
}) {
  const found = locate(movie, tap, server);
  if (!found) return <MovieUnavailable />;
  const { selectedServer, episode, currentIndex } = found;
  const route = movie;
  // Stay within the selected audio/subtitle version rather than jumping from dub to Vietsub.
  const episodeKeys = new Set([episode.slug, episode.name].map(episodeKey).filter(Boolean));
  const alternatives = movie.episodes.filter(({ serverName }) => language(serverName) === language(selectedServer.serverName))
    .flatMap(({ items }) => items.filter(item => [item.slug, item.name].some(value => episodeKeys.has(episodeKey(value)))));
  const sources = [...new Map([episode, ...alternatives].map(item => [JSON.stringify([item.m3u8 || '', item.embed]), item])).values()];
  const nextEpisode = selectedServer.items.slice(currentIndex + 1).find((item) => item.slug !== episode.slug);
  return (
    <main className="streamx-watch-page mx-auto space-y-6 py-4 sm:py-6 lg:py-8">
      <div className="streamx-watch-header space-y-2">
        <Link
          href={movieHref(route)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Quay lại chi tiết phim</span>
        </Link>
        <h1 className="line-clamp-2 break-words text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
          {movie.name} · {episode.name || episode.slug}
        </h1>
        <p className="streamx-watch-server text-sm text-[var(--text-muted)]">{selectedServer.serverName}</p>
      </div>

      <WatchClient
        key={`${movie.source}:${movie.slug}:${episode.slug}:${selectedServer.serverName}`}
        sources={sources}
        backHref={movieHref(route)}
        nextHref={nextEpisode ? movieHref(route, nextEpisode.slug, selectedServer.serverName) : undefined}
        target={{
          source: movie.source ?? 'kkphim',
          slug: route.slug,
          title: movie.name,
          originName: movie.originName, year: movie.year,
          poster: movie.posterUrl || movie.thumbUrl,
          episode: episode.slug,
          episodeName: episode.name || episode.slug,
          server: selectedServer.serverName,
        }}
      />
      {children}
      <EpisodeList key={episode.slug + ':' + movie.episodes.indexOf(selectedServer)}
        movie={route}
        groups={movie.episodes.map(({ serverName, items }) => ({ serverName, items: items.map(({ name, slug }) => ({ name, slug })) }))}
        currentGroup={movie.episodes.indexOf(selectedServer)} episode={episode.slug} />
    </main>
  );
}
