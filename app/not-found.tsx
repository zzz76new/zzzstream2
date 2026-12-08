import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-8">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Không tìm thấy trang</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Đường dẫn phim hoặc trang bạn mở hiện không tồn tại.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-xl bg-[var(--accent-solid)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-solid-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)]"
        >
          Về trang chủ
        </Link>
      </div>
    </main>
  );
}
