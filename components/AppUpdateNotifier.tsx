'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, X } from 'lucide-react';

type PlatformKey = 'tv' | 'mobile' | 'windows';

interface ReleaseInfo {
  tag: string;
  version: string;
  versionCode?: number;
  changelog?: string[];
  pageUrl: string;
  downloadUrl: string;
  fileName: string;
}

interface DetectedClient {
  platform: PlatformKey;
  installedVersion: string;
  installedCode: number;
  forcedPreview?: boolean;
}

declare global {
  interface Window {
    ZzzNativeUpdater?: boolean;
  }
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

function versionCodeFromSemver(value: string): number {
  const [major, minor, patch] = parseSemver(value);
  return major * 1_000_000 + minor * 1_000 + patch + 1;
}

function isNewerVersion(latest: string, current: string): boolean {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

function isVideoPlaying(): boolean {
  if (typeof document === 'undefined') return false;
  return Array.from(document.querySelectorAll('video')).some((video) => !video.paused && !video.ended);
}

function detectClient(): DetectedClient | null {
  if (typeof window === 'undefined') return null;
  const ua = navigator.userAgent || '';
  // Newer APKs run a native versionCode check + downloader popup directly in Android.
  if (window.ZzzNativeUpdater || /ZzzNativeUpdater/i.test(ua)) return null;
  const params = new URLSearchParams(window.location.search);

  const tvMatch = ua.match(/ZzzStreamTV(?:\/([0-9][0-9A-Za-z.-]*))?/i);
  if (tvMatch) {
    const installedVersion = tvMatch[1] ?? '0.2.4';
    return {
      platform: 'tv',
      installedVersion,
      installedCode: versionCodeFromSemver(installedVersion),
    };
  }

  const mobileMatch = ua.match(/ZzzStreamMobile(?:\/([0-9][0-9A-Za-z.-]*))?/i);
  if (mobileMatch) {
    const installedVersion = mobileMatch[1] ?? '0.2.4';
    return {
      platform: 'mobile',
      installedVersion,
      installedCode: versionCodeFromSemver(installedVersion),
    };
  }

  const desktopMatch = ua.match(/ZzzStreamDesktop(?:\/([0-9][0-9A-Za-z.-]*))?/i);
  if (desktopMatch) {
    const installedVersion = desktopMatch[1] ?? '0.2.4';
    return {
      platform: 'windows',
      installedVersion,
      installedCode: versionCodeFromSemver(installedVersion),
    };
  }

  // Optional query flag for testing the update popup in a normal browser
  if (params.get('check_update') === '1') {
    const isTv = document.documentElement.classList.contains('is-tv');
    return {
      platform: isTv ? 'tv' : 'mobile',
      installedVersion: '0.0.0',
      installedCode: 0,
      forcedPreview: true,
    };
  }

  return null;
}

function platformLabel(platform: PlatformKey): string {
  if (platform === 'tv') return 'Android TV';
  if (platform === 'windows') return 'Windows';
  return 'Android Mobile';
}

export default function AppUpdateNotifier() {
  const pathname = usePathname();
  const [update, setUpdate] = useState<{ platform: PlatformKey; info: ReleaseInfo } | null>(null);
  const updateButtonRef = useRef<HTMLAnchorElement | null>(null);
  const dismissButtonRef = useRef<HTMLButtonElement | null>(null);
  const isWatchPage = pathname.startsWith('/xem-phim/');

  useEffect(() => {
    const client = detectClient();
    if (!client) return;

    const controller = new AbortController();
    fetch('/api/app-update', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<Record<PlatformKey, ReleaseInfo | null>> | null) => {
        if (controller.signal.aborted || !data || window.ZzzNativeUpdater) return;
        const info = data[client.platform];
        if (!info?.version || !info.downloadUrl) return;
        if (!client.forcedPreview) {
          try {
            if (window.sessionStorage.getItem(DISMISS_PREFIX + info.tag) === '1') return;
          } catch { /* Ignore storage errors. */ }
          const newer = typeof info.versionCode === 'number' && info.versionCode > 0 && client.installedCode > 0
            ? info.versionCode > client.installedCode
            : isNewerVersion(info.version, client.installedVersion);
          if (!newer) return;
        }
        setUpdate({ platform: client.platform, info });
      })
      .catch(() => {
        // Silent fallback when offline or API unavailable.
      });

    return () => controller.abort();
  }, []);

  const visible = Boolean(update) && !isWatchPage && !isVideoPlaying();

  useEffect(() => {
    if (!visible) return;
    const frame = window.requestAnimationFrame(() => {
      updateButtonRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [visible]);

  if (!update || !visible) return null;

  const changelog = update.info.changelog?.length
    ? update.info.changelog
    : ['Cập nhật giao diện, hiệu năng và sửa lỗi mới nhất.'];

  function dismiss() {
    if (!update) return;
    try {
      window.sessionStorage.setItem(DISMISS_PREFIX + update.info.tag, '1');
    } catch { /* Ignore storage errors. */ }
    setUpdate(null);
  }

  return (
    <div
      data-zzz-update-modal="true"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          dismiss();
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          event.preventDefault();
          dismissButtonRef.current?.focus();
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          event.preventDefault();
          updateButtonRef.current?.focus();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="zzz-update-title"
        className="w-[min(420px,100%)] rounded-2xl border border-[var(--accent-soft-border)] bg-[#111113] p-5 text-[var(--text-primary)] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 id="zzz-update-title" className="text-base font-bold leading-snug sm:text-lg">
              Có bản cập nhật mới ({platformLabel(update.platform)})
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Phiên bản <strong className="text-[var(--accent-soft-text)]">v{update.info.version}</strong>
              {typeof update.info.versionCode === 'number' && update.info.versionCode > 0 && (
                <span className="text-[var(--text-muted)]"> (mã {update.info.versionCode})</span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            data-update-dismiss="true"
            aria-label="Đóng thông báo cập nhật"
            className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <ul className="mt-3 space-y-1.5 rounded-xl bg-black/30 p-3 text-sm leading-relaxed text-[var(--text-secondary)]">
          {changelog.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <a
            ref={updateButtonRef}
            href={update.info.downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent-solid)] px-4 text-sm font-bold text-white transition-transform duration-150 hover:bg-[var(--accent-solid-hover)] focus-visible:outline-2 focus-visible:outline-white active:scale-95"
          >
            <Download className="size-4 shrink-0" aria-hidden="true" />
            <span>Cập nhật ngay</span>
          </a>
          <button
            ref={dismissButtonRef}
            type="button"
            onClick={dismiss}
            data-update-dismiss="true"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/20 bg-white/5 px-4 text-sm font-semibold text-[var(--text-secondary)] transition-transform duration-150 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] active:scale-95"
          >
            Để sau
          </button>
        </div>
      </div>
    </div>
  );
}
