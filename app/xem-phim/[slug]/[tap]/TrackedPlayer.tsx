'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { browserAccount } from '@/lib/browserAccount';
import { flushSyncBeacon, syncNow } from '@/lib/deviceSync';
import { loadHls, type HlsInstance } from '@/lib/hlsPlayer';
import { createVisualSponsorDetector } from '@/lib/sponsorVisualMatcher';
import PlaybackControls, { type SkipRange } from './PlaybackControls';
import {
  formatWatchTime,
  markEpisodeCompleted,
  rememberOpenedEpisode,
  resumeEntry,
  subscribeHistory,
  restartWatchPosition,
  saveWatchPosition,
  type WatchTarget,
} from '@/lib/watchHistory';

const AUTO_SKIP_KEY = 'zzzstream:auto-skip-sponsor';
const AUTO_SKIP_EVENT = 'zzzstream:auto-skip-change';

function subscribeAutoSkip(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(AUTO_SKIP_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(AUTO_SKIP_EVENT, callback);
  };
}

function readAutoSkip() {
  try {
    return window.localStorage.getItem(AUTO_SKIP_KEY) !== '0';
  } catch {
    return true;
  }
}

export default function TrackedPlayer({ startAt, url, target, nextHref, backHref, sourceControls, skipRanges, onError }: {
  startAt?: number;
  url: string;
  target: WatchTarget;
  nextHref?: string;
  backHref: string;
  sourceControls?: ReactNode;
  skipRanges?: SkipRange[];
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const cancelResumeRef = useRef<(() => void) | null>(null);
  const onErrorRef = useRef(onError);
  const hlsRef = useRef<HlsInstance | null>(null);
  const [tracks, setTracks] = useState({ quality: [] as string[], audio: [] as string[], audioIndex: -1 });
  const [qualityIndex, setQualityIndex] = useState(-1);
  const [resumedFrom, setResumedFrom] = useState({ seconds: 0, remote: false });
  const [visualSponsorLabel, setVisualSponsorLabel] = useState<string | null>(null);
  const autoSkipSponsor = useSyncExternalStore(subscribeAutoSkip, readAutoSkip, () => true);

  function handleToggleAutoSkip(enabled: boolean) {
    try {
      window.localStorage.setItem(AUTO_SKIP_KEY, enabled ? '1' : '0');
      window.dispatchEvent(new Event(AUTO_SKIP_EVENT));
    } catch { /* Ignore storage access errors. */ }
  }

  const { source, slug, title, poster, episode, episodeName, server, originName, year } = target;

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const accountAtOpen = browserAccount();
    const currentTarget: WatchTarget = { source, slug, title, poster, episode, episodeName, server, originName, year };
    const entry = resumeEntry(currentTarget);
    const initialResume = startAt ?? entry?.seconds ?? 0;
    let resumeTimestamp = entry?.updatedAt ?? 0;
    let remoteResume = startAt === undefined && !!entry?.syncRemote;
    let manualSeek = false;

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
      manualSeek = true;
      pendingResume = 0;
      restored = true;
      finished = false;
      setResumedFrom({ seconds: 0, remote: false });
    };

    function triggerError() {
      if (!disposed) onErrorRef.current();
    }

    function save() {
      if (browserAccount() !== accountAtOpen || !restored || !hasPlayed || video!.seeking) return;
      const position = video!.currentTime;
      const second = Math.floor(position);
      if (second < 1) return;
      if (second === lastSavedSecond) return;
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
        if (startAt === undefined && pendingResume >= duration - 2) {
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
          setResumedFrom({ seconds: pendingResume, remote: remoteResume });
          pendingResume = 0;
        }
      }
    }

    function onSeeked() {
      if (!restored && resumeRequested) {
        restored = true;
        if (Math.abs(video!.currentTime - pendingResume) <= 3) setResumedFrom({ seconds: pendingResume, remote: remoteResume });
        pendingResume = 0;
      }
      if (restored && hasPlayed) {
        save();
      }
    }

    function track() {
      if (!restored && pendingResume > 0) {
        tryRestore();
        return;
      }
      if (Date.now() - lastWrite >= 4000) save();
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
        save();
      }
    }

    function ended() {
      markEpisodeCompleted(currentTarget);
      finished = true;
      restored = true;
      lastSavedSecond = -1;
      save();
      void syncNow(false, true);
    }

    function onPause() {
      save();
      void syncNow(false, true);
    }

    function onPageHide() {
      save();
      flushSyncBeacon();
    }

    function onVisibility() {
      if (document.visibilityState === 'hidden') {
        save();
        void syncNow(false, true);
      }
    }

    const unsubscribe = subscribeHistory(() => {
      if (startAt !== undefined || hasPlayed || !video.paused || manualSeek || resumeRequested) return;
      const latest = resumeEntry(currentTarget);
      if (!latest?.syncRemote || !latest.seconds || latest.updatedAt <= resumeTimestamp) return;
      resumeTimestamp = latest.updatedAt;
      remoteResume = true;
      pendingResume = latest.seconds;
      restored = false;
      tryRestore();
    });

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
      unsubscribe();
      save();
      void syncNow(false, true);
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
      document.removeEventListener('visibilitychange', onVisibility);
      disposeHls?.();
      video.removeAttribute('src');
      video.load();
    };
  }, [url, source, slug, title, poster, episode, episodeName, server, originName, year, startAt]);

  useEffect(() => {
    if (resumedFrom.seconds <= 0) return;
    const timer = window.setTimeout(() => setResumedFrom({ seconds: 0, remote: false }), 9000);
    return () => window.clearTimeout(timer);
  }, [resumedFrom]);

  useEffect(() => {
    const detector = createVisualSponsorDetector();
    if (!detector) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video) return;
      const match = detector.check(video);
      setVisualSponsorLabel(match ? match.label : null);
    }, 650);
    return () => window.clearInterval(timer);
  }, [url]);

  return (
    <div className="space-y-2">
      <PlaybackControls videoRef={videoRef} frameRef={frameRef} title={title} episode={episodeName} nextHref={nextHref}
        backHref={backHref} sourceControls={sourceControls}
        skipRanges={skipRanges} visualSponsorLabel={visualSponsorLabel} autoSkipSponsor={autoSkipSponsor} onToggleAutoSkipSponsor={handleToggleAutoSkip}
        resumeNotice={resumedFrom.seconds > 0 && (
          <div className="streamx-resume-panel">
            <span role="status">Tiếp tục từ {formatWatchTime(resumedFrom.seconds)}{resumedFrom.remote && ' (đã xem trên thiết bị khác)'}</span>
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
          crossOrigin="anonymous"
          playsInline
          preload="metadata"
          aria-label={title}
          className="streamx-player-video"
        />
      </PlaybackControls>
    </div>
  );
}
