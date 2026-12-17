import { redirect } from 'next/navigation';
import { currentAccount } from '@/lib/account';
import { Suspense } from 'react';
import MovieParts from '@/components/MovieParts';
import MovieUnavailable from '@/components/MovieUnavailable';
import { resolveMovie } from '@/lib/movieResolver';
import ProviderWatch from './ProviderWatch';

export default async function WatchPage({ params, searchParams }: {
  params: Promise<{ slug: string; tap: string }>;
  searchParams: Promise<{ original?: string; year?: string; server?: string }>;
}) {
  if (!await currentAccount()) redirect('/tai-khoan');
  const [{ slug, tap }, query] = await Promise.all([params, searchParams]);
  const movie = await resolveMovie(slug, { originName: query.original, year: query.year });
  if (!movie?.episodes.length) return <MovieUnavailable />;
  const server = typeof query.server === 'string' ? query.server : undefined;
  return <ProviderWatch movie={movie} tap={tap} server={server}>
    <Suspense fallback={null}><MovieParts movie={movie} /></Suspense>
  </ProviderWatch>;
}
