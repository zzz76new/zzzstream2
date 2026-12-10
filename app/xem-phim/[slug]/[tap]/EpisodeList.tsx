'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { movieHref } from '@/lib/movieLinks';
import { completedEpisodes, subscribeHistory } from '@/lib/watchHistory';
import type { UnifiedEpisode, UnifiedMovie } from '@/types/movie';

const pageSize = 24;

export default function EpisodeList({ movie, groups, currentGroup, episode }: {
  movie: Pick<UnifiedMovie, 'slug' | 'source'>;
  groups: { serverName: string; items: Pick<UnifiedEpisode, 'name' | 'slug'>[] }[];
  currentGroup: number;
  episode: string;
}) {
  const [groupIndex, setGroupIndex] = useState(currentGroup);
  const [chunk, setChunk] = useState(Math.floor(Math.max(0, groups[currentGroup].items.findIndex((item) => item.slug === episode)) / pageSize));
  const list = useRef<HTMLElement>(null);
  const activeLink = useRef<HTMLAnchorElement>(null);
  const group = groups[groupIndex];
  const completed = useSyncExternalStore(
    subscribeHistory,
    () => completedEpisodes({ slug: movie.slug, source: movie.source ?? 'kkphim' }, group.serverName),
    () => '[]',
  );
  const watched = JSON.parse(completed) as string[];
  const pages = Math.ceil(group.items.length / pageSize);

  useEffect(() => {
    const element = list.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      activeLink.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      observer.disconnect();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={list} className="streamx-episodes space-y-3" aria-label="Chọn tập phim">
      <h2 className="font-bold">Chọn tập phim</h2>
      <div className={group.items.length > pageSize ? 'streamx-episode-filters streamx-episode-filters-sticky' : 'streamx-episode-filters'}>
        {groups.length > 1 && <div className="streamx-source-chips" aria-label="Nhóm phát">
          {groups.map((item, index) => (
            <button key={index} type="button" aria-pressed={groupIndex === index} onClick={() => {
              setGroupIndex(index);
              const active = index === currentGroup ? item.items.findIndex((entry) => entry.slug === episode) : 0;
              setChunk(Math.floor(Math.max(0, active) / pageSize));
            }}>{item.serverName}</button>
          ))}
        </div>}
        {pages > 1 && <select aria-label="Khoảng tập" value={chunk} onChange={(event) => setChunk(Number(event.target.value))}>
          {Array.from({ length: pages }, (_, index) => (
            <option key={index} value={index}>{index * pageSize + 1}–{Math.min(group.items.length, (index + 1) * pageSize)}</option>
          ))}
        </select>}
      </div>
      <nav className="streamx-episode-grid" aria-label={group.serverName}>
        {group.items.slice(chunk * pageSize, (chunk + 1) * pageSize).map((item, index) => {
          const active = groupIndex === currentGroup && item.slug === episode;
          const label = item.name || item.slug;
          const seen = watched.includes(item.slug);
          return <Link key={item.slug + ':' + index} ref={active ? activeLink : undefined}
            href={movieHref(movie, item.slug, group.serverName)} aria-current={active ? 'page' : undefined}
            aria-label={label + (seen ? ', đã xem' : '')} data-watched={seen} title={label}>
            <span>{label.replace(/^tập\s+(?=\d)/i, '')}</span>
          </Link>;
        })}
      </nav>
    </section>
  );
}
