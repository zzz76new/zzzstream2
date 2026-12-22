'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Film, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { movieHref } from '@/lib/movieLinks';
import type { UnifiedMovie } from '@/types/movie';

const searchErrorMessage = 'Tạm thời không tải được gợi ý từ nguồn phim.';

export default function SmartSearch() {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ term: string; items: UnifiedMovie[]; error?: string }>();
  const [retryCount, setRetryCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const suggestionsId = useId();
  const router = useRouter();
  const term = query.trim();
  const requestKey = `${term}#${retryCount}`;
  const loading = term.length >= 2 && result?.term !== requestKey;
  const items = result?.term === requestKey ? result.items : [];
  const error = result?.term === requestKey ? result.error : undefined;
  const showDropdown = isOpen && term.length >= 2;

  useEffect(() => {
    function handleClickOutside(event: PointerEvent) {
      if (event.target instanceof Node && !searchRef.current?.contains(event.target)) setIsOpen(false);
    }
    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ keyword: term });
        const response = await fetch(`/api/movies?${params}`, { signal: controller.signal });
        const data: { items?: UnifiedMovie[]; error?: string } = await response.json();
        if (controller.signal.aborted) return;
        if (response.ok && Array.isArray(data.items)) {
          setResult({ term: requestKey, items: data.items });
        } else {
          setResult({ term: requestKey, items: [], error: data.error ?? searchErrorMessage });
        }
      } catch {
        if (!controller.signal.aborted) setResult({ term: requestKey, items: [], error: searchErrorMessage });
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, requestKey]);

  function submitSearch(event?: React.FormEvent) {
    event?.preventDefault();
    if (!term) return;
    setIsOpen(false);
    router.push(`/tim-kiem?${new URLSearchParams({ keyword: term })}`);
  }

  return (
    <div
      ref={searchRef}
      className="relative w-full min-w-0 max-w-xl"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setIsOpen(false);
      }}
    >
      <form onSubmit={submitSearch} role="search" className="relative w-full">
        <button
          type="submit"
          tabIndex={-1}
          aria-label="Tìm kiếm"
          className="absolute inset-y-0 left-0 flex size-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <Search aria-hidden="true" className="size-4" />
        </button>
        <input
          type="text"
          aria-label="Tìm phim"
          aria-controls={showDropdown ? suggestionsId : undefined}
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder="Tìm phim…"
          className="min-h-11 w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-11 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm transition-colors"
        />
        {query && (
          <button
            type="button"
            aria-label="Xóa từ khóa"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery('');
              setResult(undefined);
              setIsOpen(false);
              searchRef.current?.querySelector('input')?.focus();
            }}
            className="absolute inset-y-0 right-0 flex size-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </form>

      {showDropdown && (
        <div
          id={suggestionsId}
          className="streamx-search-suggestions liquid-glass fixed top-[64px] z-50 min-w-0 max-h-[min(400px,65dvh)] overflow-y-auto rounded-2xl sm:absolute sm:top-full sm:mt-2"
        >
          {loading ? (
            <p role="status" className="flex items-center gap-2.5 p-3.5 text-sm text-[var(--text-secondary)]">
              <Loader2 className="size-4 shrink-0 text-[var(--accent)] motion-safe:animate-spin" aria-hidden="true" />
              <span>Đang tìm phim…</span>
            </p>
          ) : error ? (
            <div role="alert" className="p-3.5 space-y-2.5">
              <p className="flex items-start gap-2 text-sm text-[var(--accent-soft-text)]">
                <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </p>
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--bg-control)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          ) : (
            <>
              {items.map((movie) => {
                const poster = movie.posterUrl || movie.thumbUrl;
                const meta = [movie.year, movie.quality, movie.lang].filter(Boolean).join(' · ');
                return (
                  <Link
                    key={movie.id}
                    href={movieHref(movie)}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-3 border-b border-[var(--border-subtle)] p-2.5 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)] transition-colors"
                  >
                    {poster ? (
                      <Image
                        src={poster}
                        alt=""
                        width={36}
                        height={54}
                        unoptimized
                        className="h-14 w-9 shrink-0 rounded-md bg-zinc-900 object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--bg-control)]">
                        <Film className="size-4 text-[var(--text-muted)]" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <span className="line-clamp-2 font-medium leading-snug text-[var(--text-primary)]">
                        {movie.name}
                      </span>
                      {meta && (
                        <span className="block truncate text-xs text-[var(--text-muted)]">
                          {meta}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
              {!items.length && (
                <p role="status" className="p-3.5 text-sm text-[var(--text-secondary)]">
                  Không tìm thấy phim phù hợp với “{term}”.
                </p>
              )}
              <button
                type="button"
                onClick={() => submitSearch()}
                className="min-h-11 w-full wrap-anywhere px-3 text-sm font-semibold text-[var(--accent-soft-text)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)] transition-colors"
              >
                Xem kết quả cho “{term}”
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
