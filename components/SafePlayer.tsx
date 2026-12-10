'use client';

interface SafePlayerProps {
  embedUrl: string;
  title?: string;
}

export default function SafePlayer({ embedUrl, title }: SafePlayerProps) {
  if (!embedUrl) {
    return (
      <div className="w-full aspect-video bg-[var(--bg-surface)] rounded-2xl flex items-center justify-center border border-[var(--border-subtle)] p-4 text-center">
        <p className="text-[var(--text-secondary)] text-sm">Đang tải video hoặc chưa có nguồn phát…</p>
      </div>
    );
  }

  return (
    <div className="streamx-embedded-frame relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-[var(--border-subtle)] shadow-lg">
      <iframe
        src={embedUrl}
        title={title || 'Trình phát phim'}
        className="w-full h-full border-0"
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
        allowFullScreen
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      />
    </div>
  );
}
