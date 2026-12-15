'use client';

import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import { episodeKey, fold } from '@/lib/movieIdentity';
import type { MovieChoice } from '@/lib/movieResolver';
import type { MovieSource } from '@/types/movie';
import MovieUnavailable from '@/components/MovieUnavailable';
import WatchClient from './WatchClient';
import EpisodeList from './EpisodeList';

function subscribePreference(listener: () => void) {
  window.addEventListener('streamx-provider-change', listener);
  return () => window.removeEventListener('streamx-provider-change', listener);
}

function preferredProvider(): MovieSource {
  return document.cookie.split('; ').includes('streamx-provider=nguonc') ? 'nguonc' : 'kkphim';
}

const providerIds = ['kkphim', 'nguonc'] as const;

function language(name: string) {
  const normalized = fold(name);
  return ['long tieng', 'thuyet minh', 'vietsub'].find(tag => normalized.includes(tag)) ?? normalized;
}

function locate(choice: MovieChoice, tap: string, server?: string) {
  const movie = choice.movie;
  if (!movie) return null;
  const groups = movie.episodes.filter(group => !server || language(group.serverName) === language(server))
    .sort((a, b) => Number(b.serverName === server) - Number(a.serverName === server));
  for (const selectedServer of groups) {
    const currentIndex = selectedServer.items.findIndex(item =>
      [item.slug, item.name].some(value => episodeKey(value) === episodeKey(tap)));
    if (currentIndex >= 0) return { movie, selectedServer, currentIndex, episode: selectedServer.items[currentIndex] };
  }
  return null;
}

export default function ProviderWatch({ choices, preferred, tap, server, slug, children }: {
  choices: Record<MovieSource, MovieChoice>; preferred: MovieSource; tap: string; server?: string; slug: string; children?: ReactNode;
}) {
  const persisted = useSyncExternalStore(subscribePreference, preferredProvider, () => preferred);
  const [override, setSelected] = useState<MovieSource>();
  const selected = override ?? persisted;
  const frame = useRef<HTMLDivElement>(null);
  const [handoff, setHandoff] = useState<number>();
  const primary = locate(choices.kkphim, tap, server);
  const secondary = locate(choices.nguonc, tap, server);
  const matches = {
    kkphim: primary ?? (secondary && locate(choices.kkphim, secondary.episode.name, server)),
    nguonc: secondary ?? (primary && locate(choices.nguonc, primary.episode.name, server)),
  };
  const active = matches[selected] ? selected : selected === 'kkphim' ? 'nguonc' : 'kkphim';
  const found = matches[active];
  if (!found) return <MovieUnavailable />;
  const { movie, selectedServer, episode, currentIndex } = found;
  const route = { slug: choices.kkphim.movie?.slug ?? slug, source: movie.source, originName: movie.originName, year: movie.year };
  const sources = movie.episodes.filter(({ serverName }) => serverName === selectedServer.serverName)
    .flatMap(({ items }) => items.filter((item) => item.slug === episode.slug));
  const nextEpisode = selectedServer.items.slice(currentIndex + 1).find((item) => item.slug !== episode.slug);
  return (
    <main className="streamx-watch-page mx-auto space-y-6 py-4 sm:py-6 lg:py-8">
      <div className="space-y-2">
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
        <p className="text-sm text-[var(--text-muted)]">{selectedServer.serverName}</p>
      </div>

      <div ref={frame}>
        <WatchClient startAt={handoff}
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
      </div>
      <section aria-label="Máy chủ phát" className="space-y-2">
        <div className="grid gap-2 sm:max-w-md [grid-template-columns:repeat(auto-fill,minmax(min(100%,9rem),1fr))]">
          {providerIds.map((id, index) => {
            const available = matches[id];
            const reason = choices[id].movie?.episodes.length ? 'Thiếu tập hoặc bản tiếng đang xem' : choices[id].reason;
            return <div key={id}>
              <button type="button" disabled={!available} aria-pressed={active === id}
                aria-describedby={!available ? 'reason-' + id : undefined}
                className="min-h-11 w-full rounded-lg bg-[var(--bg-control)] px-3 aria-pressed:bg-[var(--accent-solid)] aria-pressed:text-white disabled:opacity-50"
                onClick={() => {
                  if (id === active) return;
                  const video = frame.current?.querySelector('video');
                  setHandoff(video && video.readyState >= 1 ? video.currentTime : undefined);
                  document.cookie = 'streamx-provider=' + id + '; Path=/; Max-Age=31536000; SameSite=Lax';
                  setSelected(id);
                  window.dispatchEvent(new Event('streamx-provider-change'));
                }}>Máy chủ {index + 1}</button>
              {!available && <small id={'reason-' + id}>{reason}</small>}
            </div>;
          })}
        </div>
        {active === 'nguonc' && <p role="status" className="text-sm">Đang dùng Máy chủ 2</p>}
      </section>
      {children}
      <EpisodeList key={episode.slug + ':' + movie.episodes.indexOf(selectedServer)}
        movie={route}
        groups={movie.episodes.map(({ serverName, items }) => ({ serverName, items: items.map(({ name, slug }) => ({ name, slug })) }))}
        currentGroup={movie.episodes.indexOf(selectedServer)} episode={episode.slug} />
    </main>
  );
}
