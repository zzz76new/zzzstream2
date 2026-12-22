import type { UnifiedEpisode } from '@/types/movie';

export type PlaybackAttempt = {
  selected: number;
  preferred: number;
  mode: 'hls' | 'embed' | 'failed';
  attempted: string[];
  revision: number;
};

function orderedIndices(sources: UnifiedEpisode[], start: number) {
  return sources.map((_, offset) => (start + offset) % sources.length);
}

export function beginPlayback(sources: UnifiedEpisode[], preferred = 0, revision = 0, respectSelection = false): PlaybackAttempt {
  const order = orderedIndices(sources, preferred);
  const exact = sources[preferred];
  const hls = respectSelection && exact?.embed && !exact.m3u8
    ? undefined : order.find(index => !!sources[index]?.m3u8);
  const embed = order.find(index => !!sources[index]?.embed);
  return { selected: hls ?? embed ?? preferred, preferred, mode: hls !== undefined ? 'hls' : embed !== undefined ? 'embed' : 'failed', attempted: [], revision };
}

export function failPlayback(sources: UnifiedEpisode[], current: PlaybackAttempt, revision: number): PlaybackAttempt {
  if (current.revision !== revision || current.mode !== 'hls') return current;
  const failed = sources[current.selected]?.m3u8;
  const attempted = failed ? [...current.attempted, failed] : current.attempted;
  const hls = orderedIndices(sources, current.selected + 1).find(index => {
    const url = sources[index]?.m3u8;
    return url && !attempted.includes(url);
  });
  const embed = orderedIndices(sources, current.preferred).find(index => !!sources[index]?.embed);
  return {
    ...current, attempted, revision: current.revision + 1,
    selected: hls ?? embed ?? current.selected,
    mode: hls !== undefined ? 'hls' : embed !== undefined ? 'embed' : 'failed',
  };
}
