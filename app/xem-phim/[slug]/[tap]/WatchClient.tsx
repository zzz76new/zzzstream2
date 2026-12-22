'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import SafePlayer from '@/components/SafePlayer';
import { formatWatchTime, parseWatchTime, rememberOpenedEpisode, resumeSeconds, saveWatchPosition, subscribeHistory, type WatchTarget } from '@/lib/watchHistory';
import type { UnifiedEpisode } from '@/types/movie';
import { beginPlayback, failPlayback } from '@/lib/playbackFallback';
import { parseMediaPlaylistSponsorRanges, resolveFirstVariantHref } from '@/lib/hlsSponsorParser';
import type { SkipRange } from './PlaybackControls';
import TrackedPlayer from './TrackedPlayer';

async function detectSponsorRangesInBrowser(m3u8Url: string, signal: AbortSignal): Promise<SkipRange[] | null> {
  const res = await fetch(m3u8Url, { signal });
  if (!res.ok) return null;
  let text = await res.text();
  if (!text.includes('#EXTM3U')) return null;
  let activeUrl = res.url || m3u8Url;

  if (text.includes('#EXT-X-STREAM-INF')) {
    const variantUrl = resolveFirstVariantHref(text, activeUrl);
    if (!variantUrl) return null;
    const subRes = await fetch(variantUrl, { signal });
    if (!subRes.ok) return null;
    text = await subRes.text();
    if (!text.includes('#EXTM3U')) return null;
    activeUrl = subRes.url || variantUrl;
  }

  return parseMediaPlaylistSponsorRanges(text, activeUrl).skipRanges;
}

const controlStyle = 'min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-control)] px-4 text-sm font-medium hover:bg-[var(--bg-control-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';

function EmbeddedPlayback({ embed, target }: { embed: string; target: WatchTarget }) {
  const saved = useSyncExternalStore(subscribeHistory, () => resumeSeconds(target), () => 0);
  const [notice, setNotice] = useState('');
  const { source, slug, title, poster, episode, episodeName, server, originName, year } = target;

  useEffect(() => {
    rememberOpenedEpisode({ source, slug, title, poster, episode, episodeName, server, originName, year });
  }, [source, slug, title, poster, episode, episodeName, server, originName, year]);

  function saveManually(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('watch-time');
    const seconds = typeof value === 'string' ? parseWatchTime(value) : null;
    if (seconds === null) {
      setNotice('Nhập mốc theo dạng 12:34 hoặc 1:12:34.');
    } else if (saveWatchPosition(target, seconds, 0, false)) {
      setNotice(`Đã lưu mốc ${formatWatchTime(seconds)}.`);
    } else {
      setNotice('Trình duyệt không cho phép lưu mốc này.');
    }
  }

  return (
    <>
      <SafePlayer embedUrl={embed} title={target.title} />
      <p className="streamx-watch-support text-sm text-[var(--text-secondary)]">
        {saved > 0
          ? `Đã mở ${episodeName} · Mốc đã lưu ${formatWatchTime(saved)}. Tua đến mốc này trong trình phát.`
          : `Đã mở ${episodeName}. Nguồn nhúng bên thứ ba không cho đọc thời gian phát tự động — bạn có thể lưu mốc thủ công bên dưới.`}
      </p>
      <form onSubmit={saveManually} className="streamx-watch-support flex flex-wrap items-center gap-2">
        <input name="watch-time" aria-label="Mốc đang xem" placeholder="Ví dụ 12:34" required
          className="min-h-11 w-36 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-base focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]" />
        <button type="submit" className={controlStyle}>Lưu mốc xem</button>
        {notice && <p role="status" className="basis-full text-sm text-[var(--text-secondary)]">{notice}</p>}
      </form>
    </>
  );
}

export default function WatchClient({ startAt, target, sources, nextHref, backHref }: { startAt?: number; target: WatchTarget; sources: UnifiedEpisode[]; nextHref?: string; backHref: string }) {
  const [attempt, setAttempt] = useState(() => beginPlayback(sources));
  const [sponsorMap, setSponsorMap] = useState<Record<string, SkipRange[]>>({});
  const requestedHlsRef = useRef<Set<string>>(new Set());
  const { selected, mode, revision } = attempt;
  const { embed, m3u8 } = sources[selected] ?? {};

  useEffect(() => {
    if (mode !== 'hls' || !m3u8) return;
    const requested = requestedHlsRef.current;
    if (requested.has(m3u8)) return;
    requested.add(m3u8);

    let settled = false;
    const controller = new AbortController();
    (async () => {
      try {
        // Parse directly in the user's browser first (CDNs like phim1280 allow CORS * for clients
        // while blocking cloud datacenter IPs like Vercel); fall back to /api/hls-filter if blocked.
        const directRanges = await detectSponsorRangesInBrowser(m3u8, controller.signal).catch(() => null);
        if (controller.signal.aborted) return;
        if (directRanges !== null) {
          settled = true;
          setSponsorMap((prev) => ({ ...prev, [m3u8]: directRanges }));
          return;
        }
        const res = await fetch(`/api/hls-filter?url=${encodeURIComponent(m3u8)}`, { signal: controller.signal });
        const data = res.ok ? ((await res.json()) as { skipRanges?: SkipRange[] }) : null;
        if (controller.signal.aborted) return;
        settled = true;
        setSponsorMap((prev) => ({ ...prev, [m3u8]: Array.isArray(data?.skipRanges) ? data.skipRanges : [] }));
      } catch {
        if (!settled) requested.delete(m3u8);
      }
    })();

    return () => {
      if (!settled) requested.delete(m3u8);
      controller.abort();
    };
  }, [mode, m3u8]);

  const skipRanges = m3u8 ? sponsorMap[m3u8] : undefined;

  const handleError = useCallback(() => {
    setAttempt(current => failPlayback(sources, current, revision));
  }, [sources, revision]);
  const canUseHls = sources.some(source => source.m3u8);
  const sourceControls = (
    <>
        {sources.length > 1 && (
          <select aria-label="Máy chủ phát" value={selected} className={controlStyle}
            onChange={(event) => {
              const preferred = Number(event.target.value);
              setAttempt(current => beginPlayback(sources, preferred, current.revision + 1, true));
            }}>
            {sources.map((_, index) => (
              <option key={index} value={index}>Luồng {index + 1}</option>
            ))}
          </select>
        )}
        {((mode === 'embed' && canUseHls) || (mode === 'hls' && embed)) && (
          <button type="button" className={controlStyle}
            onClick={() => setAttempt(current => current.mode === 'embed'
              ? beginPlayback(sources, current.selected, current.revision + 1)
              : { ...current, mode: 'embed', revision: current.revision + 1 })}>
            {mode === 'embed' ? 'Phát có lưu vị trí' : 'Dùng nguồn dự phòng'}
          </button>
        )}
    </>
  );

  return (
    <div className="streamx-watch-media min-w-0 space-y-3">
      {mode === 'failed' ? (
        <div className="streamx-watch-error">
          <p role="alert">Tạm thời không phát được video.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className={controlStyle} onClick={() => setAttempt(current => beginPlayback(sources, current.preferred, current.revision + 1))}>Thử lại</button>
            {sourceControls}
          </div>
        </div>
      ) : m3u8 && mode === 'hls' ? (
        <TrackedPlayer startAt={revision === 0 ? startAt : undefined} key={revision} url={m3u8} target={target} nextHref={nextHref} backHref={backHref}
          skipRanges={skipRanges} sourceControls={sourceControls} onError={handleError} />
      ) : embed && mode === 'embed' ? (
        <>
          <EmbeddedPlayback key={revision} embed={embed} target={target} />
          <div className="streamx-watch-support streamx-source-chips">{sourceControls}</div>
        </>
      ) : (
        <div className="streamx-watch-error">
          <p role="status">Tạm thời không phát được tập này.</p>
          {sourceControls}
        </div>
      )}
    </div>
  );
}
