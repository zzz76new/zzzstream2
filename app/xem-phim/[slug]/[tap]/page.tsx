import { redirect } from 'next/navigation';
import { currentAccount } from '@/lib/account';
import { Suspense } from 'react';
import MovieParts from '@/components/MovieParts';
import { cookies } from 'next/headers';
import { resolveMovies } from '@/lib/movieResolver';
import ProviderWatch from './ProviderWatch';

export default async function WatchPage({ params, searchParams }: {
  params: Promise<{ slug: string; tap: string }>;
  searchParams: Promise<{ original?: string; year?: string; server?: string }>;
}) {
  if (!await currentAccount()) redirect('/tai-khoan');
  const [{ slug, tap }, query, jar] = await Promise.all([params, searchParams, cookies()]);
  const choices = await resolveMovies(slug, { originName: query.original, year: query.year });
  const preferred = jar.get('streamx-provider')?.value === 'nguonc' ? 'nguonc' : 'kkphim';
  const movie = choices.kkphim.movie ?? choices.nguonc.movie;
  return <ProviderWatch key={JSON.stringify([slug, tap, query.server])} slug={slug} tap={tap}
    choices={choices} server={typeof query.server === 'string' ? query.server : undefined} preferred={preferred}>
    {movie && <Suspense fallback={null}><MovieParts movie={movie} /></Suspense>}
  </ProviderWatch>;
}
