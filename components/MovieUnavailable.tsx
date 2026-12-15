'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

export default function MovieUnavailable() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <main className="streamx-watch-page mx-auto space-y-3 py-8">
    <p role="status">Hiện cả hai máy chủ đều chưa cung cấp phim hoặc tập này.</p>
    <button className="min-h-11 rounded-lg bg-[var(--bg-control)] px-4" disabled={pending}
      onClick={() => start(() => router.refresh())}>{pending ? 'Đang tải…' : 'Thử lại'}</button>
  </main>;
}
