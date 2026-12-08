export default function Loading() {
  return (
    <main className="mx-auto max-w-[1440px] space-y-6 p-4 sm:p-6 lg:p-8" aria-busy="true">
      <div className="flex items-center gap-3">
        <span className="h-6 w-1 rounded-full bg-[var(--accent)]" aria-hidden="true" />
        <p role="status" className="text-sm font-medium text-[var(--text-secondary)]">
          Đang tải dữ liệu phim…
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {Array.from({ length: 12 }).map((_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="aspect-[2/3] w-full bg-[var(--bg-control)]" />
            <div className="space-y-2 p-2.5 sm:p-3">
              <div className="h-3.5 w-5/6 rounded bg-[var(--bg-control)]" />
              <div className="h-3 w-3/5 rounded bg-[var(--bg-control)]" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
