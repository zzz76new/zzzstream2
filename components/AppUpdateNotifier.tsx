'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

type PlatformKey = 'tv' | 'mobile' | 'windows';

interface ReleaseInfo {
  tag: string;
  version: string;
  pageUrl: string;
  downloadUrl: string;
  fileName: string;
}

interface DetectedClient {
  platform: PlatformKey;
  installedVersion: string;
  forcedPreview?: boolean;
}

const DISMISS_PREFIX = 'zzzstream:dismiss-update:';

function parseSemver(value: string): [number, number, number] {
  const clean = value.replace(/^tv-/, '').replace(/^v/i, '').split('-')[0] ?? '';
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10));
  return [
    Number.isFinite(parts[0]) ? parts[0] : 0,
    Number.isFinite(parts[1]) ? parts[1] : 0,
    Number.isFinite(parts[2]) ? parts[2] : 0,
  ];
}

function isNewerVersion(latest: string, current: string): boolean {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

function detectClient(): DetectedClient | null {
  if (typeof window === 'undefined') return null;
  const ua = navigator.userAgent || '';
  const params = new URLSearchParams(window.location.search);

  const tvMatch = ua.match(/ZzzStreamTV(?:\/([0-9][0-9A-Za-z.-]*))?/i);
  if (tvMatch) return { platform: 'tv', installedVersion: tvMatch[1] ?? '0.0.0' };

  const mobileMatch = ua.match(/ZzzStreamMobile(?:\/([0-9][0-9A-Za-z.-]*))?/i);
  if (mobileMatch) return { platform: 'mobile', installedVersion: mobileMatch[1] ?? '0.0.0' };

  const desktopMatch = ua.match(/ZzzStreamDesktop(?:\/([0-9][0-9A-Za-z.-]*))?/i);
  if (desktopMatch) return { platform: 'windows', installedVersion: desktopMatch[1] ?? '0.0.0' };

  // Optional query flag for testing the update banner in a normal browser
  if (params.get('check_update') === '1') {
    const isTv = document.documentElement.classList.contains('is-tv');
    return { platform: isTv ? 'tv' : 'mobile', installedVersion: '0.0.0', forcedPreview: true };
  }

  return null;
}

function platformLabel(platform: PlatformKey): string {
  if (platform === 'tv') return 'Android TV';
  if (platform === 'windows') return 'Windows';
  return 'Android Mobile';
}

export default function AppUpdateNotifier() {
  const [update, setUpdate] = useState<{ platform: PlatformKey; info: ReleaseInfo } | null>(null);

  useEffect(() => {
    const client = detectClient();
    if (!client) return;

    const controller = new AbortController();
    fetch('/api/app-update', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<Record<PlatformKey, ReleaseInfo | null>> | null) => {
        if (controller.signal.aborted || !data) return;
        const info = data[client.platform];
        if (!info?.version || !info.downloadUrl) return;
        if (!client.forcedPreview) {
          try {
            if (window.sessionStorage.getItem(DISMISS_PREFIX + info.tag) === '1') return;
          } catch { /* Ignore storage errors. */ }
          // Older APKs without version in User-Agent still see a prompt when tag is newer than baseline 0.2.4
          const current = client.installedVersion === '0.0.0' ? '0.2.4' : client.installedVersion;
          if (!isNewerVersion(info.version, current)) return;
        }
        setUpdate({ platform: client.platform, info });
      })
      .catch(() => {
        // Silent fallback when offline or API unavailable.
      });

    return () => controller.abort();
  }, []);

  if (!update) return null;

  function dismiss() {
    if (!update) return;
    try {
      window.sessionStorage.setItem(DISMISS_PREFIX + update.info.tag, '1');
    } catch { /* Ignore storage errors. */ }
    setUpdate(null);
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed right-3 bottom-24 z-[60] w-[min(340px,calc(100vw-1.5rem))] rounded-2xl border border-[var(--accent-soft-border)] bg-[#1b1b21]/95 p-3.5 text-[var(--text-primary)] shadow-2xl sm:right-5 sm:bottom-5"
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-bold leading-snug">
            Có bản cập nhật mới ({platformLabel(update.platform)})
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Phiên bản <strong className="text-[var(--accent-soft-text)]">v{update.info.version}</strong> đã sẵn sàng trên GitHub.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Đóng thông báo cập nhật"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <a
          href={update.info.downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-3 text-xs font-bold text-white transition-colors hover:bg-[var(--accent-solid-hover)] focus-visible:outline-2 focus-visible:outline-white"
        >
          <Download className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Cập nhật ngay</span>
        </a>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex min-h-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-[var(--text-secondary)] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
        >
          Để sau
        </button>
      </div>
    </aside>
  );
}
