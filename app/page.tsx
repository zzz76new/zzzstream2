import { connection } from 'next/server';
import { getMovieDetail, getMovies } from '@/lib/api';
import ContinueWatchingSection from '@/components/ContinueWatchingSection';
import HeroSpotlight from '@/components/HeroSpotlight';
import MovieGrid from './MovieGrid';

const FEATURED_SLUG = 'tieng-yeu-nay-anh-dich-duoc-khong';
const FEATURED_HERO_POSTER = '/featured/can-this-love/hero-main.jpg';
const FEATURED_HERO_SCENES = [
  '/featured/can-this-love/scene-1.jpg',
  '/featured/can-this-love/scene-2.jpg',
  '/featured/can-this-love/scene-3.jpg',
  '/featured/can-this-love/scene-4.jpg',
  '/featured/can-this-love/scene-5.jpg',
];

const sections = [
  { title: 'Phim mới cập nhật', type: 'phim-moi-cap-nhat' },
  { title: 'Phim bộ nổi bật', type: 'phim-bo' },
  { title: 'Phim lẻ nổi bật', type: 'phim-le' },
];

export default async function HomePage() {
  await connection();
  const [featuredResult, ...results] = await Promise.allSettled([
    getMovieDetail(FEATURED_SLUG),
    ...sections.map(({ type }) => getMovies(type)),
  ]);
  const pinnedMovie = featuredResult.status === 'fulfilled' ? featuredResult.value : null;
  const featured = pinnedMovie ?? (results[0].status === 'fulfilled' ? results[0].value[0] : undefined);

  return (
    <main className="streamx-home-main mx-auto max-w-[1440px] space-y-8 p-4 sm:space-y-10 sm:p-6 lg:p-8">
      <h1 className="sr-only">Trang chủ ZzzStream</h1>
      {featured && (
        <HeroSpotlight
          movie={featured}
          posterOverride={featured.slug === FEATURED_SLUG ? FEATURED_HERO_POSTER : undefined}
          orbitImages={featured.slug === FEATURED_SLUG ? FEATURED_HERO_SCENES : undefined}
        />
      )}
      <ContinueWatchingSection />
      {sections.map(({ title, type }, index) => {
        const result = results[index];
        const movies = result.status === 'fulfilled' ? result.value.slice(0, 12) : [];
        return (
          <section
            key={type}
            aria-labelledby={type}
            className="zzz-fade-up space-y-4"
            style={{ animationDelay: `${Math.min(index + 1, 4) * 55}ms` }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                <h2 id={type} className="text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl truncate">
                  {title}
                </h2>
              </div>
              {movies.length > 0 && (
                <span className="shrink-0 rounded-full bg-[var(--bg-control)] px-2.5 py-0.5 text-xs font-medium tabular-nums text-[var(--text-muted)]">
                  {movies.length} phim
                </span>
              )}
            </div>
            {result.status === 'rejected' ? (
              <p
                role="alert"
                className="rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] p-4 text-sm text-[var(--accent-soft-text)]"
              >
                Tạm thời không tải được danh sách phim. Vui lòng tải lại trang sau.
              </p>
            ) : movies.length ? (
              <MovieGrid movies={movies} />
            ) : (
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-muted)]">
                Chưa có phim trong danh sách này.
              </p>
            )}
          </section>
        );
      })}
    </main>
  );
}
