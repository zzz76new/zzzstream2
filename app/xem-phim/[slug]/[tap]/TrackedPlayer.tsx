'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { loadHls, type HlsInstance } from '@/lib/hlsPlayer';
import PlaybackControls from './PlaybackControls';
import {
  formatWatchTime,
  markEpisodeCompleted,
  rememberOpenedEpisode,
  resumeSeconds,
  restartWatchPosition,
  saveWatchPosition,
  type WatchTarget,
} from '@/lib/watchHistory';

export default function TrackedPlayer({ url, target, nextHref, backHref, sourceControls, onError }: {
  url: string;
  target: WatchTarget;
  nextHref?: string;
  backHref: string;
  sourceControls?: ReactNode;
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const cancelResumeRef = useRef<(() => void) | null>(null);
  const onErrorRef = useRef(onError);
  const hlsRef = useRef<HlsInstance | null>(null);
  const [tracks, setTracks] = useState({ quality: [] as string[], audio: [] as string[], audioIndex: -1 });
  const [qualityIndex, setQualityIndex] = useState(-1);
  const [resumedFrom, setResumedFrom] = useState<number>(0);

  const { source, slug, title, poster, episode, episodeName, server } = target;

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const currentTarget: WatchTarget = { source, slug, title, poster, episode, episodeName, server };
    const initialResume = resumeSeconds(currentTarget);

    let disposeHls: (() => void) | undefined;
    let disposed = false;
    let hasPlayed = false;
    let finished = false;
    let pendingResume = initialResume > 0 ? initialResume : 0;
    let resumeRequested = false;
    let restored = pendingResume === 0;
    let usingNative = Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
    let lastSavedSecond = -1;
    let lastWrite = 0;

    cancelResumeRef.current = () => {
      pendingResume = 0;
      restored = true;
      finished = false;
      setResumedFrom(0);
    };

    function triggerError() {
      if (!disposed) onErrorRef.current();
    }

    function save(force = false) {
      if (!restored || !hasPlayed || video!.seeking) return;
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
      if (restored || pendingResume <= 0 || resumeRequested) return;
      const duration = video!.duration;
      if (Number.isFinite(duration) && duration > 0) {
        if (pendingResume >= duration - 2) {
          restored = true;
          pendingResume = 0;
          return;
        }
        if (Math.abs(video!.currentTime - pendingResume) > 1.5) {
          try {
            resumeRequested = true;
            video!.currentTime = pendingResume;
            return;
          } catch {
            resumeRequested = false;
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
      if (!restored && resumeRequested) {
        restored = true;
        if (Math.abs(video!.currentTime - pendingResume) <= 3) setResumedFrom(pendingResume);
        pendingResume = 0;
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
      markEpisodeCompleted(currentTarget);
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
        hlsRef.current = hls;
        disposeHls = () => hls.destroy();
        const syncTracks = () => {
          if (disposed) return;
          setTracks({
            quality: hls.levels.map(({ height, bitrate, name }, index) => {
              const rate = bitrate > 0 ? ` · ${(bitrate / 1_000_000).toFixed(1)} Mbps` : '';
              return (height > 0 ? `${height}p` : name || `Mức ${index + 1}`) + rate;
            }),
            audio: (hls.audioTracks ?? []).map(({ name, lang }, index) => name || lang || `Kênh ${index + 1}`),
            audioIndex: hls.audioTrack,
          });
        };
        for (const event of [Hls.Events.MANIFEST_PARSED, Hls.Events.LEVELS_UPDATED, Hls.Events.AUDIO_TRACKS_UPDATED, Hls.Events.AUDIO_TRACK_SWITCHED]) {
          if (event) hls.on(event, syncTracks);
        }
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
      cancelResumeRef.current = null;
      hlsRef.current = null;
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
  }, [url, source, slug, title, poster, episode, episodeName, server]);

  useEffect(() => {
    if (resumedFrom <= 0) return;
    const timer = window.setTimeout(() => setResumedFrom(0), 9000);
    return () => window.clearTimeout(timer);
  }, [resumedFrom]);

  return (
    <div className="space-y-2">
      <PlaybackControls videoRef={videoRef} frameRef={frameRef} title={title} episode={episodeName} nextHref={nextHref}
        backHref={backHref} sourceControls={sourceControls}
        resumeNotice={resumedFrom > 0 && (
          <div className="streamx-resume-panel">
            <span role="status">Tiếp tục từ {formatWatchTime(resumedFrom)}</span>
            <button type="button" onClick={() => {
              const video = videoRef.current;
              if (!video) return;
              try {
                video.currentTime = 0;
                cancelResumeRef.current?.();
                restartWatchPosition(target);
              } catch { /* The media source may have just become unavailable. */ }
            }}>Xem từ đầu</button>
          </div>
        )}
        onManualSeek={() => cancelResumeRef.current?.()}
        quality={{ options: tracks.quality, selected: qualityIndex, onSelect: (index) => {
          if (!hlsRef.current) return;
          hlsRef.current.nextLevel = index;
          setQualityIndex(index);
        } }}
        hlsAudio={{ options: tracks.audio, selected: tracks.audioIndex, onSelect: (index) => {
          if (hlsRef.current) hlsRef.current.audioTrack = index;
        } }}>
        <video
          ref={videoRef}
          playsInline
          preload="metadata"
          aria-label={title}
          className="streamx-player-video"
        />
      </PlaybackControls>
    </div>
  );
}
