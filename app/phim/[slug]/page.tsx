import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Play } from 'lucide-react';
import { getMovieDetail } from '@/lib/api';
import { movieHref } from '@/lib/movieLinks';

export default async function MoviePage({ params, searchParams }: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ source?: string }>;
}) {
  const [{ slug }, { source }] = await Promise.all([params, searchParams]);
  const movie = await getMovieDetail(slug, source === 'nguonc' ? 'nguonc' : 'kkphim')
    .catch(() => undefined);

  if (movie === undefined) {
    return (
      <main className="mx-auto max-w-5xl p-4 sm:p-8">
        <div role="alert" className="rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] p-5 space-y-3">
          <p className="text-sm font-medium text-[var(--accent-soft-text)]">
            Tạm thời không tải được thông tin phim từ nguồn phát.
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

  const poster = movie.posterUrl || movie.thumbUrl;
  const firstServer = movie.episodes[0];
  const firstEpisode = firstServer?.items[0];
  return (
    <main className="mx-auto max-w-5xl space-y-8 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col items-start gap-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center sm:p-6">
        {poster && (
          <Image
            src={poster}
            alt=""
            width={180}
            height={270}
            unoptimized
            className="aspect-[2/3] w-36 shrink-0 rounded-xl bg-zinc-900 object-cover border border-[var(--border-subtle)] sm:w-44"
          />
        )}
        <div className="min-w-0 flex-1 space-y-3.5">
          <div className="space-y-1">
            <h1 className="break-words text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl lg:text-4xl">
              {movie.name}
            </h1>
            {movie.originName && (
              <p className="text-sm text-[var(--text-muted)] break-words">{movie.originName}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 text-xs sm:text-sm">
            {[movie.year, movie.quality, movie.lang, movie.time, movie.episodeCurrent]
              .filter(Boolean)
              .map((label, index) => (
                <span
                  key={index}
                  className="rounded-lg bg-[var(--bg-control)] px-2.5 py-1 font-medium text-[var(--text-primary)]"
                >
                  {label}
                </span>
              ))}
          </div>
          {(movie.category?.length || movie.country?.length) ? (
            <p className="text-xs text-[var(--text-muted)]">
              {[movie.category?.join(', '), movie.country?.join(', ')].filter(Boolean).join(' · ')}
            </p>
          ) : null}
          {firstEpisode && (
            <div className="pt-1">
              <Link
                href={movieHref(movie, firstEpisode.slug, firstServer?.serverName)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent-solid)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-solid-hover)] active:scale-95 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
              >
                <Play size={16} className="fill-current" aria-hidden="true" /> Xem phim
              </Link>
            </div>
          )}
        </div>
      </div>

      {movie.description && (
        <section className="space-y-2.5">
          <h2 className="text-lg font-bold text-[var(--text-primary)]">Nội dung phim</h2>
          <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
            {movie.description}
          </p>
          {(movie.director || movie.casts) && (
            <dl className="grid gap-1.5 pt-2 text-xs text-[var(--text-muted)] sm:text-sm">
              {movie.director && (
                <div>
                  <dt className="inline font-semibold text-[var(--text-secondary)]">Đạo diễn: </dt>
                  <dd className="inline">{movie.director}</dd>
                </div>
              )}
              {movie.casts && (
                <div>
                  <dt className="inline font-semibold text-[var(--text-secondary)]">Diễn viên: </dt>
                  <dd className="inline">{movie.casts}</dd>
                </div>
              )}
            </dl>
          )}
        </section>
      )}

      <section className="space-y-3.5">
        <h2 className="text-lg font-bold text-[var(--text-primary)]">Danh sách tập</h2>
        {movie.episodes.length ? (
          <div className="space-y-4">
            {movie.episodes.map((server, index) => (
              <div key={index} className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {server.serverName}
                </p>
                <div className="flex flex-wrap gap-2">
                  {server.items.map((episode) => (
                    <Link
                      key={episode.slug}
                      href={movieHref(movie, episode.slug, server.serverName)}
                      className="inline-flex min-h-11 min-w-[44px] items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-control)] px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--bg-control-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      {episode.name || episode.slug}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-sm text-[var(--text-muted)]">
            Phim này chưa có tập để xem.
          </p>
        )}
      </section>
    </main>
  );
}
