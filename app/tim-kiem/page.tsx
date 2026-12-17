import Link from 'next/link';
import { searchMoviesFiltered } from '@/lib/api';
import SearchFilters from '@/components/SearchFilters';
import { buildSearchHref, type AppliedFilters } from '@/lib/searchLinks';
import MovieGrid from '../MovieGrid';

function singleParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{
    keyword?: string | string[];
    category?: string | string[];
    year?: string | string[];
    lang?: string | string[];
    page?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const term = singleParam(params.keyword);
  const applied: AppliedFilters = {
    category: singleParam(params.category),
    year: singleParam(params.year),
    lang: singleParam(params.lang),
  };
  const parsedPage = Number.parseInt(singleParam(params.page) || '1', 10);
  const currentPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const hasActiveFilters = Boolean(applied.category || applied.year || applied.lang);

  const searchResult = term
    ? await searchMoviesFiltered(term, {
        category: applied.category,
        year: applied.year,
        lang: applied.lang,
        page: currentPage,
      }).catch(() => null)
    : null;

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 p-4 sm:p-6 lg:p-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="break-words text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
            {term ? <>Kết quả tìm kiếm cho “{term}”</> : 'Tìm kiếm phim'}
          </h1>
          {term && searchResult && searchResult.totalItems > 0 && (
            <span className="rounded-full bg-[var(--bg-control)] px-3 py-1 text-xs font-medium tabular-nums text-[var(--text-muted)]">
              {searchResult.totalItems} kết quả
            </span>
          )}
        </div>

        {term && <SearchFilters keyword={term} applied={applied} />}
      </div>

      {!term ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
          <p className="text-sm text-[var(--text-secondary)]">
            Nhập tên phim tiếng Việt có dấu hoặc tên gốc vào ô tìm kiếm ở đầu trang rồi nhấn Enter.
          </p>
        </div>
      ) : searchResult === null ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] p-5 space-y-3"
        >
          <p className="text-sm font-medium text-[var(--accent-soft-text)]">
            {hasActiveFilters
              ? 'Nguồn tìm kiếm có bộ lọc đang gián đoạn. Bạn có thể bỏ bộ lọc để tìm qua nguồn dự phòng.'
              : 'Tạm thời không kết nối được nguồn tìm kiếm. Vui lòng thử lại sau.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={buildSearchHref(term, applied, currentPage)}
              className="inline-flex min-h-11 items-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              Thử tải lại
            </Link>
            {hasActiveFilters && (
              <Link
                href={buildSearchHref(term, {})}
                className="inline-flex min-h-11 items-center rounded-xl bg-[var(--accent-solid)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-solid-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                Xóa bộ lọc
              </Link>
            )}
          </div>
        </div>
      ) : searchResult.items.length ? (
        <>
          <MovieGrid movies={searchResult.items} />
          {searchResult.totalPages > 1 && (
            <nav aria-label="Phân trang kết quả" className="flex items-center justify-center gap-3 pt-2">
              {searchResult.page > 1 ? (
                <Link
                  href={buildSearchHref(term, applied, searchResult.page - 1)}
                  className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  Trang trước
                </Link>
              ) : (
                <span className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-muted)] opacity-50">
                  Trang trước
                </span>
              )}
              <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
                Trang {searchResult.page} / {searchResult.totalPages}
              </span>
              {searchResult.page < searchResult.totalPages ? (
                <Link
                  href={buildSearchHref(term, applied, searchResult.page + 1)}
                  className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  Trang sau
                </Link>
              ) : (
                <span className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-muted)] opacity-50">
                  Trang sau
                </span>
              )}
            </nav>
          )}
        </>
      ) : (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">
            {hasActiveFilters
              ? `Không tìm thấy phim nào cho “${term}” với bộ lọc hiện tại.`
              : `Không tìm thấy phim phù hợp với “${term}”. Hãy thử từ khóa ngắn hơn hoặc không dấu.`}
          </p>
          <div className="flex flex-wrap gap-2">
            {hasActiveFilters && (
              <Link
                href={buildSearchHref(term, {})}
                className="inline-flex min-h-11 items-center rounded-xl bg-[var(--accent-solid)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-solid-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                Xóa bộ lọc
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-xl bg-[var(--bg-control)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              Về trang chủ
            </Link>
          </div>
        </div>
      )}
    </main>
  );
}
