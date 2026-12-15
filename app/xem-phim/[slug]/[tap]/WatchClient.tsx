'use client';

import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import SafePlayer from '@/components/SafePlayer';
import { formatWatchTime, parseWatchTime, rememberOpenedEpisode, resumeSeconds, saveWatchPosition, subscribeHistory, type WatchTarget } from '@/lib/watchHistory';
import type { UnifiedEpisode } from '@/types/movie';
import TrackedPlayer from './TrackedPlayer';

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
  const [selected, setSelected] = useState(0);
  const [embedded, setEmbedded] = useState(false);
  const [failed, setFailed] = useState(false);
  const { embed, m3u8 } = sources[selected];

  const handleError = useCallback(() => setFailed(true), []);
  const sourceControls = (
    <>
        {sources.length > 1 && (
          <select aria-label="Máy chủ phát" value={selected} className={controlStyle}
            onChange={(event) => {
              setSelected(Number(event.target.value));
              setEmbedded(false);
              setFailed(false);
            }}>
            {sources.map((_, index) => (
              <option key={index} value={index}>Luồng {index + 1}</option>
            ))}
          </select>
        )}
        {m3u8 && embed && (
          <button type="button" className={controlStyle}
            onClick={() => { setEmbedded(!embedded); setFailed(false); }}>
            {embedded ? 'Phát có lưu vị trí' : 'Dùng nguồn dự phòng'}
          </button>
        )}
    </>
  );

  return (
    <div className="streamx-watch-media min-w-0 space-y-3">
      {failed && !embedded ? (
        <div className="streamx-watch-error">
          <p role="alert">Tạm thời không phát được video.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className={controlStyle} onClick={() => setFailed(false)}>Thử lại</button>
            {sourceControls}
          </div>
        </div>
      ) : m3u8 && !embedded ? (
        <TrackedPlayer startAt={startAt} key={selected} url={m3u8} target={target} nextHref={nextHref} backHref={backHref}
          sourceControls={sourceControls} onError={handleError} />
      ) : embed ? (
        <>
          <EmbeddedPlayback key={selected} embed={embed} target={target} />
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
