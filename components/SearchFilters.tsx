'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SlidersHorizontal, X } from 'lucide-react';

export const CATEGORY_OPTIONS = [
  { slug: 'hanh-dong', label: 'Hành động' },
  { slug: 'tinh-cam', label: 'Tình cảm' },
  { slug: 'hai-huoc', label: 'Hài hước' },
  { slug: 'chinh-kich', label: 'Chính kịch' },
  { slug: 'tam-ly', label: 'Tâm lý' },
  { slug: 'bi-an', label: 'Bí ẩn' },
  { slug: 'kinh-di', label: 'Kinh dị' },
  { slug: 'vien-tuong', label: 'Viễn tưởng' },
  { slug: 'phieu-luu', label: 'Phiêu lưu' },
  { slug: 'co-trang', label: 'Cổ trang' },
  { slug: 'hinh-su', label: 'Hình sự' },
  { slug: 'gia-dinh', label: 'Gia đình' },
  { slug: 'chien-tranh', label: 'Chiến tranh' },
] as const;

export const YEAR_OPTIONS = ['2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019', '2018'] as const;

export const LANG_OPTIONS = [
  { value: 'vietsub', label: 'Vietsub' },
  { value: 'thuyet-minh', label: 'Thuyết minh' },
  { value: 'long-tieng', label: 'Lồng tiếng' },
] as const;

export interface AppliedFilters {
  category: string;
  year: string;
  lang: string;
}

export function buildSearchHref(keyword: string, filters: Partial<AppliedFilters>, page?: number) {
  const params = new URLSearchParams();
  if (keyword.trim()) params.set('keyword', keyword.trim());
  if (filters.category) params.set('category', filters.category);
  if (filters.year) params.set('year', filters.year);
  if (filters.lang) params.set('lang', filters.lang);
  if (page && page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/tim-kiem?${query}` : '/tim-kiem';
}

export function labelForCategory(slug: string) {
  return CATEGORY_OPTIONS.find((item) => item.slug === slug)?.label ?? slug;
}

export function labelForLang(value: string) {
  return LANG_OPTIONS.find((item) => item.value === value)?.label ?? value;
}

export default function SearchFilters({
  keyword,
  applied,
}: {
  keyword: string;
  applied: AppliedFilters;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<AppliedFilters>(applied);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  const titleId = useId();

  const activeCount = [applied.category, applied.year, applied.lang].filter(Boolean).length;

  useEffect(() => {
    if (!open) return;

    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function openSheet() {
    setDraft(applied);
    setOpen(true);
  }

  function closeWithoutApplying() {
    setDraft(applied);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function applyFilters() {
    setOpen(false);
    router.push(buildSearchHref(keyword, draft));
    triggerRef.current?.focus();
  }

  function clearFilters() {
    const empty: AppliedFilters = { category: '', year: '', lang: '' };
    setDraft(empty);
    setOpen(false);
    router.push(buildSearchHref(keyword, empty));
    triggerRef.current?.focus();
  }

  function removeOne(key: keyof AppliedFilters) {
    const next = { ...applied, [key]: '' };
    router.push(buildSearchHref(keyword, next));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          ref={triggerRef}
          type="button"
          onClick={openSheet}
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95 transition-colors"
        >
          <SlidersHorizontal className="size-4 shrink-0" aria-hidden="true" />
          <span>Bộ lọc</span>
          {activeCount > 0 && (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--accent-solid)] px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
              {activeCount}
            </span>
          )}
        </button>

        {applied.category && (
          <button
            type="button"
            onClick={() => removeOne('category')}
            aria-label={`Bỏ lọc thể loại ${labelForCategory(applied.category)}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] px-3 text-xs font-semibold text-[var(--accent-soft-text)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <span>{labelForCategory(applied.category)}</span>
            <X className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}

        {applied.year && (
          <button
            type="button"
            onClick={() => removeOne('year')}
            aria-label={`Bỏ lọc năm ${applied.year}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] px-3 text-xs font-semibold text-[var(--accent-soft-text)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <span>Năm {applied.year}</span>
            <X className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}

        {applied.lang && (
          <button
            type="button"
            onClick={() => removeOne('lang')}
            aria-label={`Bỏ lọc ngôn ngữ ${labelForLang(applied.lang)}`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] px-3 text-xs font-semibold text-[var(--accent-soft-text)] hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <span>{labelForLang(applied.lang)}</span>
            <X className="size-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}

        {activeCount > 0 && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Xóa bộ lọc
          </button>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-[var(--overlay-backdrop)] sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeWithoutApplying();
          }}
        >
          <div
            id={dialogId}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="flex max-h-[84dvh] w-full flex-col rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl sm:max-w-lg sm:rounded-2xl sm:border"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 sm:px-5">
              <div>
                <h2 id={titleId} className="text-base font-bold text-[var(--text-primary)]">
                  Bộ lọc tìm kiếm
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Lọc trực tiếp trên kho phim KKPhim
                </p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeWithoutApplying}
                aria-label="Đóng bộ lọc"
                className="inline-flex size-11 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
              <fieldset className="space-y-2.5">
                <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Thể loại
                </legend>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={draft.category === ''}
                    onClick={() => setDraft((prev) => ({ ...prev, category: '' }))}
                    className={`min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                      draft.category === ''
                        ? 'border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)]'
                    }`}
                  >
                    Tất cả
                  </button>
                  {CATEGORY_OPTIONS.map((item) => {
                    const selected = draft.category === item.slug;
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setDraft((prev) => ({ ...prev, category: selected ? '' : item.slug }))}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                          selected
                            ? 'border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-2.5">
                <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Năm phát hành
                </legend>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={draft.year === ''}
                    onClick={() => setDraft((prev) => ({ ...prev, year: '' }))}
                    className={`min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                      draft.year === ''
                        ? 'border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)]'
                    }`}
                  >
                    Tất cả
                  </button>
                  {YEAR_OPTIONS.map((year) => {
                    const selected = draft.year === year;
                    return (
                      <button
                        key={year}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setDraft((prev) => ({ ...prev, year: selected ? '' : year }))}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                          selected
                            ? 'border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)]'
                        }`}
                      >
                        {year}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-2.5">
                <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Ngôn ngữ
                </legend>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={draft.lang === ''}
                    onClick={() => setDraft((prev) => ({ ...prev, lang: '' }))}
                    className={`min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                      draft.lang === ''
                        ? 'border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)]'
                    }`}
                  >
                    Tất cả
                  </button>
                  {LANG_OPTIONS.map((item) => {
                    const selected = draft.lang === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setDraft((prev) => ({ ...prev, lang: selected ? '' : item.value }))}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                          selected
                            ? 'border-[var(--accent-soft-border)] bg-[var(--accent-soft-bg)] text-[var(--accent-soft-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            <div className="flex items-center gap-2.5 border-t border-[var(--border-subtle)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-4">
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-11 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-control)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-control-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors"
              >
                Xóa bộ lọc
              </button>
              <button
                type="button"
                onClick={applyFilters}
                className="min-h-11 flex-1 rounded-xl bg-[var(--accent-solid)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-solid-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors"
              >
                Áp dụng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
