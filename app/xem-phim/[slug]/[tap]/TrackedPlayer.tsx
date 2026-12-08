'use client';

import { useEffect, useRef } from 'react';
import { loadHls } from '@/lib/hlsPlayer';
import { rememberOpenedEpisode, resumeSeconds, saveWatchPosition, type WatchTarget } from '@/lib/watchHistory';

export default function TrackedPlayer({ url, target, onError }: {
  url: string;
  target: WatchTarget;
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let disposeHls: (() => void) | undefined;
    let disposed = false;
    let hasPlayed = false;
    let finished = false;
    let usingNative = Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
    let lastSavedSecond = -1;
    let lastWrite = 0;

    function save() {
      const position = video!.currentTime;
      const second = Math.floor(position);
      if (!hasPlayed || second === lastSavedSecond) return;
      saveWatchPosition(target, position, video!.duration, finished || video!.ended);
      lastSavedSecond = second;
      lastWrite = Date.now();
    }

    function restore() {
      const position = resumeSeconds(target);
      const duration = video!.duration;
      if (position > 0 && Number.isFinite(duration) && position < duration) {
        video!.currentTime = position;
      }
    }

    function track() {
      if (Date.now() - lastWrite >= 5000) save();
    }

    function playing() {
      if (!hasPlayed) rememberOpenedEpisode(target);
      hasPlayed = true;
      finished = false;
    }

    function ended() {
      finished = true;
      lastSavedSecond = -1;
      save();
    }

    function onVisibility() {
      if (document.visibilityState === 'hidden') save();
    }

    video.addEventListener('loadedmetadata', restore, { once: true });
    video.addEventListener('playing', playing);
    video.addEventListener('timeupdate', track);
    video.addEventListener('pause', save);
    video.addEventListener('seeked', save);
    video.addEventListener('ended', ended);
    video.addEventListener('error', mediaError);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onVisibility);

    function startHls() {
      loadHls().then((Hls) => {
        if (disposed) return;
        if (!Hls.isSupported()) {
          onError();
          return;
        }
        const hls = new Hls({ enableWorker: false });
        disposeHls = () => hls.destroy();
        hls.on(Hls.Events.ERROR, (_event, error) => {
          if (error.fatal && !disposed) onError();
        });
        hls.attachMedia(video!);
        hls.loadSource(url);
      }).catch(() => { if (!disposed) onError(); });
    }

    function mediaError() {
      if (!usingNative || hasPlayed) {
        onError();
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
      save();
      disposed = true;
      video.removeEventListener('loadedmetadata', restore);
      video.removeEventListener('playing', playing);
      video.removeEventListener('timeupdate', track);
      video.removeEventListener('pause', save);
      video.removeEventListener('seeked', save);
      video.removeEventListener('ended', ended);
      video.removeEventListener('error', mediaError);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onVisibility);
      disposeHls?.();
      video.removeAttribute('src');
      video.load();
    };
  }, [url, target, onError]);

  return (
    <div className="aspect-video overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-black">
      <video ref={videoRef} controls playsInline preload="metadata" aria-label={target.title} className="h-full w-full" />
    </div>
  );
}
