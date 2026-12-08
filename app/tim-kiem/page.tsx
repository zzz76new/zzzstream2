import Link from 'next/link';
import { searchMovies } from '@/lib/api';
import MovieGrid from '../MovieGrid';

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ keyword?: string | string[] }>;
}) {
  const { keyword } = await searchParams;
  const term = (Array.isArray(keyword) ? keyword[0] : keyword)?.trim() ?? '';
  const movies = term ? await searchMovies(term).catch(() => null) : [];

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="break-words text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
          {term ? <>Kết quả tìm kiếm cho “{term}”</> : 'Tìm kiếm phim'}
        </h1>
        {term && movies && movies.length > 0 && (
          <span className="rounded-full bg-[var(--bg-control)] px-3 py-1 text-xs font-medium tabular-nums text-[var(--text-muted)]">
            {movies.length} kết quả
          </span>
        )}
      </div>

      {!term ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
          <p className="text-sm text-[var(--text-secondary)]">
            Nhập tên phim tiếng Việt hoặc tên gốc vào ô tìm kiếm ở đầu trang rồi nhấn Enter.
          </p>
        </div>
      ) : movies === null ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] p-5 space-y-3"
        >
          <p className="text-sm font-medium text-[var(--accent-soft-text)]">
            Tạm thời không kết nối được nguồn tìm kiếm. Vui lòng thử lại sau.
          </p>
          <Link
            href={`/tim-kiem?${new URLSearchParams({ keyword: term })}`}
            className="inline-flex min-h-11 items-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Thử tải lại
          </Link>
        </div>
      ) : movies.length ? (
        <MovieGrid movies={movies} />
      ) : (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">
            Không tìm thấy phim phù hợp với “{term}”. Hãy thử từ khóa ngắn hơn hoặc không dấu.
          </p>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-xl bg-[var(--bg-control)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Về trang chủ
          </Link>
        </div>
      )}
    </main>
  );
}
