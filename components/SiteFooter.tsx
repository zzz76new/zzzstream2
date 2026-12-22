import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="streamx-footer mt-auto w-full border-t border-[var(--border-subtle)] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-center gap-3 text-center">
        <p className="text-xs text-[var(--text-muted)] sm:text-sm">
          Contact:{' '}
          <a
            href="mailto:tz.van10@gmail.com"
            className="text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded"
          >
            tz.van10@gmail.com
          </a>
        </p>

        <Link
          href="/"
          className="inline-flex min-h-[40px] items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1.5 transition-colors hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95"
        >
          <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[11px] font-medium italic tracking-tight text-[var(--accent)] sm:text-xs">
            <span>Design by</span>
            <span className="text-[14px] font-bold not-italic leading-none text-[var(--text-primary)] sm:text-[15px]">Van Tin</span>
          </span>
        </Link>
      </div>
    </footer>
  );
}
