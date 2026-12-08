'use client';

import { useEffect, useRef, useState } from 'react';
import { loadHls } from '@/lib/hlsPlayer';
import {
  formatWatchTime,
  rememberOpenedEpisode,
  resumeSeconds,
  saveWatchPosition,
  type WatchTarget,
} from '@/lib/watchHistory';

export default function TrackedPlayer({ url, target, onError }: {
  url: string;
  target: WatchTarget;
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onErrorRef = useRef(onError);
  const [resumedFrom, setResumedFrom] = useState<number>(0);

  const { source, slug, title, poster, episode, episodeName } = target;

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const currentTarget: WatchTarget = { source, slug, title, poster, episode, episodeName };
    const initialResume = resumeSeconds(currentTarget);

    let disposeHls: (() => void) | undefined;
    let disposed = false;
    let hasPlayed = false;
    let finished = false;
    let pendingResume = initialResume > 0 ? initialResume : 0;
    let restored = pendingResume === 0;
    let usingNative = Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
    let lastSavedSecond = -1;
    let lastWrite = 0;

    function triggerError() {
      if (!disposed) onErrorRef.current();
    }

    function save(force = false) {
      if (!restored || !hasPlayed) return;
      const position = video!.currentTime;
      const second = Math.floor(position);
      if (second < 1) return;
      if (!force && second === lastSavedSecond) return;
      const wrote = saveWatchPosition(currentTarget, position, video!.duration, finished || video!.ended);
      if (wrote) {
        lastSavedSecond = second;
        lastWrite = Date.now();
      }
    }

    function tryRestore() {
      if (restored || pendingResume <= 0) return;
      const duration = video!.duration;
      if (Number.isFinite(duration) && duration > 0) {
        if (pendingResume >= duration - 2) {
          restored = true;
          pendingResume = 0;
          return;
        }
        if (Math.abs(video!.currentTime - pendingResume) > 1.5) {
          try {
            video!.currentTime = pendingResume;
          } catch {
            return;
          }
        }
        if (Math.abs(video!.currentTime - pendingResume) <= 2.5) {
          restored = true;
          setResumedFrom(pendingResume);
          pendingResume = 0;
        }
      }
    }

    function onSeeked() {
      if (!restored && pendingResume > 0 && Math.abs(video!.currentTime - pendingResume) <= 3) {
        restored = true;
        setResumedFrom(pendingResume);
        pendingResume = 0;
        return;
      }
      if (restored && hasPlayed) {
        save(true);
      }
    }

    function track() {
      if (!restored && pendingResume > 0) {
        tryRestore();
        return;
      }
      if (Date.now() - lastWrite >= 4000) save(false);
    }

    function playing() {
      if (!restored && pendingResume > 0) {
        tryRestore();
      }
      if (!hasPlayed) {
        rememberOpenedEpisode(currentTarget);
      }
      hasPlayed = true;
      finished = false;
      if (restored && video!.currentTime >= 1 && lastSavedSecond < 0) {
        save(true);
      }
    }

    function ended() {
      finished = true;
      restored = true;
      lastSavedSecond = -1;
      save(true);
    }

    function onPause() {
      save(true);
    }

    function onPageHide() {
      save(true);
    }

    function onVisibility() {
      if (document.visibilityState === 'hidden') save(true);
    }

    video.addEventListener('loadedmetadata', tryRestore);
    video.addEventListener('durationchange', tryRestore);
    video.addEventListener('canplay', tryRestore);
    video.addEventListener('playing', playing);
    video.addEventListener('timeupdate', track);
    video.addEventListener('pause', onPause);
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('ended', ended);
    video.addEventListener('error', mediaError);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);

    function startHls() {
      loadHls().then((Hls) => {
        if (disposed) return;
        if (!Hls.isSupported()) {
          triggerError();
          return;
        }
        const hls = new Hls({
          enableWorker: false,
          startPosition: pendingResume > 0 ? pendingResume : -1,
        });
        disposeHls = () => hls.destroy();
        hls.on(Hls.Events.ERROR, (_event, error) => {
          if (error.fatal && !disposed) triggerError();
        });
        hls.attachMedia(video!);
        hls.loadSource(url);
      }).catch(() => triggerError());
    }

    function mediaError() {
      if (!usingNative || hasPlayed) {
        triggerError();
        return;
      }
      usingNative = false;
      video!.removeAttribute('src');
      video!.load();
      startHls();
    }

    if (usingNative) video.src = url;
    else startHls();

    return () => {
      save(true);
      disposed = true;
      video.removeEventListener('loadedmetadata', tryRestore);
      video.removeEventListener('durationchange', tryRestore);
      video.removeEventListener('canplay', tryRestore);
      video.removeEventListener('playing', playing);
      video.removeEventListener('timeupdate', track);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('ended', ended);
      video.removeEventListener('error', mediaError);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      disposeHls?.();
      video.removeAttribute('src');
      video.load();
    };
  }, [url, source, slug, title, poster, episode, episodeName]);

  return (
    <div className="space-y-2">
      <div className="aspect-video overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black">
        <video
          ref={videoRef}
          controls
          playsInline
          preload="metadata"
          aria-label={title}
          className="h-full w-full"
        />
      </div>
      {resumedFrom > 0 && (
        <p role="status" className="text-xs text-[var(--text-muted)]">
          Đã khôi phục vị trí xem từ {formatWatchTime(resumedFrom)}.
        </p>
      )}
    </div>
  );
}
