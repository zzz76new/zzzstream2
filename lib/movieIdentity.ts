import type { UnifiedMovie } from '@/types/movie';

export function fold(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Keep specials distinct from regular numbered episodes.
export function episodeKey(value: string) {
  const normalized = fold(value);
  if (['full', 'tap full', 'tron bo'].includes(normalized)) return 'full';
  const match = /^(?:(?:tap|episode|ep) *)?0*(\d+)$/.exec(normalized);
  return match ? String(Number(match[1])) : normalized;
}

const sequelSuffix = /(?<=\p{L}) +([2-9]|[1-9][0-9])$/u;
const partPattern = /(?:^| )(?:phan|mua|season|part|s) *(0*[1-9]\d*)(?= |$)/g;

export function moviePart(movie: { name: string; originName: string; slug: string }) {
  for (const title of [movie.name, movie.originName, movie.slug]) {
    const match = [...fold(title).matchAll(partPattern)].at(-1);
    if (match) return Number(match[1]);
  }
  for (const title of [movie.name, movie.originName, movie.slug]) {
    const match = fold(title).match(sequelSuffix);
    if (match) return Number(match[1]);
  }
  return undefined;
}

export function compactMovieTitle(title: string) {
  return fold(title).replace(/\b(?:phan|mua|season|part|s) *(0*[1-9]\d*)\b/g, (_, number: string) => String(Number(number)));
}

export function movieSeriesTitle(title: string) {
  return fold(title).replace(partPattern, ' ').replace(/ +/g, ' ').trim().replace(sequelSuffix, '');
}

// These tags describe the playback version, not a distinct title.
const versionSuffix = / +(?:(?:viet *sub|long tieng|thuyet minh|phu de|dubbed|dub|viet dub|ban dep|hd|fhd|4k)(?: +|$))+$/;

function deduplicationName(title: string, year: string) {
  const normalized = fold(title).replace(versionSuffix, '').trim();
  return /^\d{4}$/.test(year) && normalized.endsWith(' ' + year)
    ? normalized.slice(0, -5)
    : normalized;
}

export function uniqueMovies(movies: UnifiedMovie[]) {
  const accepted: { movie: UnifiedMovie; part: number; year: string; names: Set<string> }[] = [];

  for (const movie of movies) {
    const year = String(movie.year || '').match(/^\d{4}$/)?.[0] ?? '';
    const aliases = [movie.name, movie.originName, movie.slug].map(title => deduplicationName(title, year));
    const part = moviePart({ name: aliases[0], originName: aliases[1], slug: aliases[2] }) ?? 1;
    const names = new Set(aliases.map(movieSeriesTitle).filter(Boolean));
    const matches = accepted.filter(entry => entry.part === part &&
      (!entry.year || !year || entry.year === year) && [...names].some(name => entry.names.has(name)));

    if (matches.length === 1) {
      const existing = matches[0];
      existing.year ||= year;
      for (const name of names) existing.names.add(name);
      continue;
    }

    accepted.push({ movie, part, year, names });
  }

  return accepted.map(entry => entry.movie);
}
