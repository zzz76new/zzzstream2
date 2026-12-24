'use client';

import Link from 'next/link';
import { ArrowLeft, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { formatWatchTime } from '@/lib/watchHistory';
import SeekBar, { type BufferedRange } from './SeekBar';
import VolumeControl from './VolumeControl';
import PlaybackSettings, { rates, type MediaOptions } from './PlaybackSettings';
import NextEpisode from './NextEpisode';

type NativeAudioTrack = { enabled: boolean; label: string; language: string };
type PlayerVideo = HTMLVideoElement & {
  audioTracks?: EventTarget & ArrayLike<NativeAudioTrack>;
  webkitEnterFullscreen?: () => void;
};
const feedbackIcons = { play: Play, pause: Pause, backward: RotateCcw, forward: RotateCw };
type Feedback = { text: string; action?: keyof typeof feedbackIcons; id: number };
type Tap = { x: number; y: number; side: 'left' | 'right'; type: string; wasVisible: boolean };

const coarsePointer = '(pointer: coarse), (hover: none)';
const idleDelay = 3000;

function readMedia(video?: PlayerVideo) {
  const duration = video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  const buffered: BufferedRange[] = [];
  if (video && duration) {
    const ranges = video.buffered;
    for (let index = 0; index < ranges.length; index++) {
      const start = Math.min(1, Math.max(0, ranges.start(index) / duration));
      const end = Math.min(1, ranges.end(index) / duration);
      if (end > start) buffered.push({ start, end });
    }
  }
  const subtitles = subtitleTracks(video);
  const audio = Array.from(video?.audioTracks ?? []);
  return {
    duration,
    buffered,
    time: video?.currentTime ?? 0,
    paused: !video || video.paused || video.ended,
    ended: video?.ended ?? false,
    muted: !video || video.muted || video.volume === 0,
    volume: video && !video.muted ? video.volume : 0,
    rate: video?.playbackRate ?? 1,
    seeking: video?.seeking ?? false,
    pip: Boolean(video?.requestPictureInPicture && !video.disablePictureInPicture && document.pictureInPictureEnabled && video.readyState > 0),
    pipActive: Boolean(video && document.pictureInPictureElement === video),
    subtitleOptions: subtitles.map(trackLabel),
    subtitleIndex: subtitles.findIndex((track) => track.mode === 'showing'),
    audioOptions: audio.map(trackLabel),
    audioIndex: audio.findIndex((track) => track.enabled),
  };
}

function subtitleTracks(video?: PlayerVideo | null) {
  return Array.from(video?.textTracks ?? []).filter((track) => track.kind === 'captions' || track.kind === 'subtitles');
}

function trackLabel(track: { label: string; language: string }, index: number) {
  return track.label || track.language || String(index + 1);
}

export type SkipRange = { start: number; end: number; reason?: string };

export default function PlaybackControls({ videoRef, frameRef, onManualSeek, title, episode, nextHref, backHref, resumeNotice, sourceControls, quality, hlsAudio, skipRanges = [], visualSponsorLabel = null, autoSkipSponsor = false, onToggleAutoSkipSponsor, children }: {
  videoRef: RefObject<HTMLVideoElement | null>;
  frameRef: RefObject<HTMLDivElement | null>;
  onManualSeek: () => void;
  title: string;
  episode: string;
  nextHref?: string;
  backHref: string;
  resumeNotice?: ReactNode;
  sourceControls?: ReactNode;
  quality: MediaOptions;
  hlsAudio: MediaOptions;
  skipRanges?: SkipRange[];
  visualSponsorLabel?: string | null;
  autoSkipSponsor?: boolean;
  onToggleAutoSkipSponsor?: (enabled: boolean) => void;
  children: ReactNode;
}) {
  const [media, setMedia] = useState(readMedia);
  const [active, setActive] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const idleTimer = useRef<number | undefined>(undefined);
  const tapTimer = useRef<number | undefined>(undefined);
  const feedbackTimer = useRef<number | undefined>(undefined);
  const seekTimer = useRef<number | undefined>(undefined);
  const lastActivity = useRef(0);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const feedbackId = useRef(0);
  const pressed = useRef<Tap | null>(null);
  const pendingTap = useRef<Tap | null>(null);
  const orientationLocked = useRef(false);

  const audio: MediaOptions = hlsAudio.options.length > 1 ? hlsAudio : {
    options: media.audioOptions,
    selected: media.audioIndex,
    onSelect: (index) => {
      const video = videoRef.current as PlayerVideo | null;
      Array.from(video?.audioTracks ?? []).forEach((track, item) => { track.enabled = item === index; });
      setMedia(readMedia(video ?? undefined));
    },
  };

  const checkIdle = useCallback(function checkIdle() {
    idleTimer.current = undefined;
    const video = videoRef.current;
    if (!video || video.paused || video.ended) return;
    const remaining = idleDelay - (Date.now() - lastActivity.current);
    if (remaining > 0) {
      idleTimer.current = window.setTimeout(checkIdle, remaining);
    } else {
      setActive(false);
    }
  }, [videoRef]);

  const scheduleIdle = useCallback(() => {
    if (idleTimer.current !== undefined) return;
    const video = videoRef.current;
    if (!video || video.paused || video.ended) return;
    lastActivity.current = Date.now();
    idleTimer.current = window.setTimeout(checkIdle, idleDelay);
  }, [videoRef, checkIdle]);

  const reveal = useCallback(() => {
    lastActivity.current = Date.now();
    setActive(true);
    idleTimer.current ??= window.setTimeout(checkIdle, idleDelay);
  }, [checkIdle]);

  useEffect(() => {
    const video = videoRef.current as PlayerVideo | null;
    if (!video) return;
    const nativeTracks = [video.textTracks, video.audioTracks];
    const sync = () => setMedia(readMedia(video));
    const play = () => {
      reveal();
      sync();
    };
    const playing = () => {
      scheduleIdle();
      ready();
    };
    const complete = () => {
      window.clearTimeout(seekTimer.current);
      setNotice('');
      sync();
    };
    const waiting = () => { if (!video.paused && video.readyState < 3) setBuffering(true); };
    const ready = () => { setBuffering(false); sync(); };
    const releaseOrientation = () => {
      if (!orientationLocked.current) return;
      orientationLocked.current = false;
      try { screen.orientation?.unlock?.(); } catch { /* The document may no longer be active. */ }
    };
    const syncFullscreen = () => {
      const isFullscreen = document.fullscreenElement === frameRef.current;
      setFullscreen(isFullscreen);
      if (!isFullscreen) releaseOrientation();
    };
    const beginNativeFullscreen = () => setFullscreen(true);
    const endNativeFullscreen = () => setFullscreen(false);
    const events = ['loadedmetadata', 'durationchange', 'timeupdate', 'progress', 'volumechange', 'ratechange', 'seeking', 'enterpictureinpicture', 'leavepictureinpicture'];
    const trackEvents = ['addtrack', 'removetrack', 'change'];

    for (const event of events) video.addEventListener(event, sync);
    for (const event of ['waiting', 'stalled']) video.addEventListener(event, waiting);
    for (const event of ['canplay', 'pause', 'ended', 'emptied', 'error']) video.addEventListener(event, ready);
    for (const tracks of nativeTracks) for (const event of trackEvents) tracks?.addEventListener(event, sync);
    video.addEventListener('play', play);
    video.addEventListener('playing', playing);
    video.addEventListener('seeked', complete);
    video.addEventListener('webkitbeginfullscreen', beginNativeFullscreen);
    video.addEventListener('webkitendfullscreen', endNativeFullscreen);
    document.addEventListener('fullscreenchange', syncFullscreen);
    if (!video.paused && !video.ended) scheduleIdle();
    return () => {
      for (const timer of [idleTimer, tapTimer, feedbackTimer, seekTimer]) {
        window.clearTimeout(timer.current);
        timer.current = undefined;
      }
      pressed.current = pendingTap.current = null;
      for (const event of events) video.removeEventListener(event, sync);
      for (const event of ['waiting', 'stalled']) video.removeEventListener(event, waiting);
      for (const event of ['canplay', 'pause', 'ended', 'emptied', 'error']) video.removeEventListener(event, ready);
      for (const tracks of nativeTracks) for (const event of trackEvents) tracks?.removeEventListener(event, sync);
      video.removeEventListener('play', play);
      video.removeEventListener('playing', playing);
      video.removeEventListener('seeked', complete);
      video.removeEventListener('webkitbeginfullscreen', beginNativeFullscreen);
      video.removeEventListener('webkitendfullscreen', endNativeFullscreen);
      document.removeEventListener('fullscreenchange', syncFullscreen);
      releaseOrientation();
    };
  }, [videoRef, frameRef, reveal, scheduleIdle]);

  function showFeedback(text: string, action?: Feedback['action']) {
    window.clearTimeout(feedbackTimer.current);
    setFeedback({ text, action, id: ++feedbackId.current });
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), action ? 700 : 850);
  }

  function seek(seconds: number, label?: string) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(seconds) || !Number.isFinite(video.duration) || video.duration <= 0) return;
    const destination = Math.min(video.duration, Math.max(0, seconds));
    const previous = video.currentTime;
    window.clearTimeout(seekTimer.current);
    setNotice('');
    onManualSeek();
    if (Math.abs(destination - previous) < 0.05) return;
    try {
      video.currentTime = destination;
      setMedia(readMedia(video));
      showFeedback(label ?? formatWatchTime(destination), destination < previous ? 'backward' : 'forward');
      seekTimer.current = window.setTimeout(() => {
        if (video.seeking || Math.abs(video.currentTime - destination) > 2) setNotice('Nguồn phim chưa tua được đến mốc này.');
      }, 7000);
    } catch {
      setNotice('Nguồn phim chưa cho phép tua đến mốc này.');
    }
  }

  function skip(seconds: number) {
    seek((videoRef.current?.currentTime ?? 0) + seconds, (seconds > 0 ? '+' : '−') + Math.abs(seconds) + ' giây');
  }

  async function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    setNotice('');
    reveal();
    try {
      if (video.paused || video.ended) {
        const previousFeedback = feedbackId.current;
        await video.play();
        if (videoRef.current === video && !video.paused && feedbackId.current === previousFeedback) {
          showFeedback('Phát', 'play');
        }
      } else {
        video.pause();
        showFeedback('Tạm dừng', 'pause');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice('Chưa phát được video. Bạn có thể thử lại.');
    }
  }

  async function toggleFullscreen() {
    const frame = frameRef.current;
    const video = videoRef.current as PlayerVideo | null;
    try {
      if (frame && document.fullscreenElement === frame) {
        await document.exitFullscreen();
        return;
      }
      if (frame?.requestFullscreen && document.fullscreenEnabled) {
        await frame.requestFullscreen();
        if (matchMedia(coarsePointer).matches && document.fullscreenElement === frame) {
          const orientation = screen.orientation as (ScreenOrientation & { lock?: (value: 'landscape') => Promise<void> }) | undefined;
          try {
            if (orientation?.lock) {
              await orientation.lock('landscape');
              if (document.fullscreenElement === frame) orientationLocked.current = true;
              else orientation.unlock?.();
            }
          } catch { /* The device can still rotate manually. */ }
        }
      } else if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
      else setNotice('Trình duyệt này không hỗ trợ toàn màn hình.');
    } catch {
      if (video?.webkitEnterFullscreen) {
        try { video.webkitEnterFullscreen(); return; } catch { /* Report below. */ }
      }
      setNotice('Chưa mở được toàn màn hình.');
    }
  }

  async function togglePip() {
    const video = videoRef.current;
    if (!video?.requestPictureInPicture) return;
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      setNotice('Chưa mở được cửa sổ video nổi.');
    }
  }

  function changeVolume(volume: number) {
    const video = videoRef.current;
    if (!video) return;
    video.volume = Math.min(1, Math.max(0, volume));
    video.muted = video.volume === 0;
    setMedia(readMedia(video));
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    if (video.volume === 0) {
      video.volume = 1;
      video.muted = false;
    } else video.muted = !video.muted;
    setMedia(readMedia(video));
  }

  function changeRate(rate: number) {
    const video = videoRef.current;
    if (video && rates.includes(rate)) {
      video.playbackRate = rate;
      setMedia(readMedia(video));
    }
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    reveal();
    const focused = event.target as HTMLElement;
    const onPlayerFrame = focused === frameRef.current;
    const isTv = typeof document !== 'undefined' && document.documentElement.classList.contains('is-tv');

    if ((event.key === 'Escape' || event.key === 'BrowserBack' || (isTv && event.key === 'Backspace')) && settingsOpen) {
      event.preventDefault();
      setSettingsOpen(false);
      frameRef.current?.querySelector<HTMLButtonElement>('.streamx-settings > button')?.focus();
      return;
    }
    if (focused.closest('input, select, textarea, [contenteditable="true"]') && !focused.matches('.streamx-seek input')) return;

    const key = event.key.toLowerCase();
    const video = videoRef.current;
    if (!video) return;

    if (event.key === 'MediaPlayPause') {
      if (!event.repeat) void togglePlayback();
      event.preventDefault();
      return;
    }
    if (event.key === 'MediaFastForward' || event.key === 'MediaRewind') {
      skip(event.key === 'MediaFastForward' ? 10 : -10);
      event.preventDefault();
      return;
    }

    // On Android TV, when focus is on a control button/link/seekbar inside the player,
    // let D-pad Arrow keys navigate between player buttons & episodes below instead of trapping focus!
    if (isTv && !onPlayerFrame && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      return;
    }

    // On Android TV, pressing Down while focused on the video frame itself moves focus into the controls bar
    if (isTv && onPlayerFrame && key === 'arrowdown') {
      event.preventDefault();
      const firstControl =
        frameRef.current?.querySelector<HTMLElement>('.streamx-playback-inline-play, .streamx-playback-actions button:not([disabled])');
      firstControl?.focus();
      return;
    }

    // Pressing OK / Enter / Select on the video frame toggles play/pause on TV
    if (onPlayerFrame && (key === 'enter' || key === 'select' || event.keyCode === 23)) {
      if (!event.repeat) void togglePlayback();
      event.preventDefault();
      return;
    }

    if (key === ' ' && focused.closest('button, a')) return;

    if (key === ' ' || key === 'k') {
      if (!event.repeat) void togglePlayback();
    } else if (['arrowleft', 'arrowright', 'j', 'l'].includes(key)) {
      skip(key === 'arrowleft' || key === 'j' ? -10 : 10);
    } else if (key === 'arrowup' || key === 'arrowdown') {
      changeVolume((video.muted ? 0 : video.volume) + (key === 'arrowup' ? 0.05 : -0.05));
      showFeedback('Âm lượng ' + Math.round(video.volume * 100) + '%');
    } else if (key === 'm') {
      if (!event.repeat) {
        toggleMute();
        showFeedback(video.muted ? 'Đã tắt tiếng' : 'Đã bật tiếng');
      }
    } else if (key === 'f') {
      if (!event.repeat) {
        showFeedback(fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình');
        void toggleFullscreen();
      }
    } else if (/^[0-9]$/.test(key)) {
      seek(video.duration * Number(key) / 10);
    } else if (key === '<' || key === '>') {
      const index = rates.indexOf(video.playbackRate);
      const rate = rates[Math.min(rates.length - 1, Math.max(0, (index < 0 ? rates.indexOf(1) : index) + (key === '>' ? 1 : -1)))];
      changeRate(rate);
      showFeedback(rate + '×');
    } else return;
    event.preventDefault();
  }

  function startTap(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || (event.target as HTMLElement).closest('button, a, input, select, .streamx-playback-controls')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    pressed.current = {
      x: event.clientX, y: event.clientY, type: event.pointerType,
      side: event.clientX < rect.left + rect.width / 2 ? 'left' : 'right',
      wasVisible: active,
    };
  }

  function finishTap(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
    const tap = pressed.current;
    pressed.current = null;
    if (!tap || Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 12) return;
    if ((event.target as HTMLElement).closest('button, a, input, select, .streamx-playback-controls')) return;
    if (settingsOpen) {
      setSettingsOpen(false);
      reveal();
      return;
    }
    const previous = pendingTap.current;
    if (previous) window.clearTimeout(tapTimer.current);
    pendingTap.current = null;
    if (previous?.type === tap.type && (tap.type === 'mouse' || previous.side === tap.side)) {
      reveal();
      if (tap.type === 'mouse') void toggleFullscreen();
      else skip(tap.side === 'left' ? -10 : 10);
      return;
    }
    pendingTap.current = tap;
    tapTimer.current = window.setTimeout(() => {
      pendingTap.current = null;
      if (tap.type === 'mouse') void togglePlayback();
      else if (!videoRef.current?.paused && tap.wasVisible) setActive(false);
      else reveal();
    }, tap.type === 'mouse' ? 320 : 280);
  }

  const activeSkipRange = skipRanges.find(
    (range) => Number.isFinite(range.start) && Number.isFinite(range.end) && range.end > range.start && media.time >= range.start && media.time < range.end - 0.5
  );
  const sponsorLabel = activeSkipRange?.reason ?? visualSponsorLabel ?? null;
  const lastAutoSkipAtRef = useRef(0);
  const lastVisualSkipAtRef = useRef(0);
  const onManualSeekRef = useRef(onManualSeek);
  useEffect(() => {
    onManualSeekRef.current = onManualSeek;
  }, [onManualSeek]);

  useEffect(() => {
    if (!autoSkipSponsor) return;
    const video = videoRef.current;
    if (!video) return;

    const tryAutoSkip = () => {
      if (video.readyState < 1 || video.seeking) return;
      const now = Date.now();
      const current = video.currentTime;
      const matchedRange = skipRanges.find(
        (range) => Number.isFinite(range.start) && Number.isFinite(range.end) && range.end > range.start && current >= range.start && current < range.end - 0.5
      );
      if (matchedRange && now - lastAutoSkipAtRef.current >= 1200) {
        lastAutoSkipAtRef.current = now;
        try {
          const target = Math.min(video.duration || matchedRange.end + 0.25, matchedRange.end + 0.25);
          video.currentTime = target;
          onManualSeekRef.current();
          setNotice('Đã tự bỏ qua nhà tài trợ');
        } catch {
          lastAutoSkipAtRef.current = 0;
        }
        return;
      }

      if (!matchedRange && visualSponsorLabel && now - lastVisualSkipAtRef.current >= 1200) {
        lastVisualSkipAtRef.current = now;
        try {
          video.currentTime = Math.min(video.duration || current + 3, current + 3);
          onManualSeekRef.current();
          setNotice('Đã tự bỏ qua nhà tài trợ');
        } catch {
          lastVisualSkipAtRef.current = 0;
        }
      }
    };

    tryAutoSkip();
    video.addEventListener('timeupdate', tryAutoSkip);
    video.addEventListener('seeked', tryAutoSkip);
    video.addEventListener('loadedmetadata', tryAutoSkip);
    return () => {
      video.removeEventListener('timeupdate', tryAutoSkip);
      video.removeEventListener('seeked', tryAutoSkip);
      video.removeEventListener('loadedmetadata', tryAutoSkip);
    };
  }, [autoSkipSponsor, skipRanges, visualSponsorLabel, videoRef]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const visible = active || media.paused || dragging || settingsOpen || Boolean(sponsorLabel && !autoSkipSponsor);
  const time = Math.min(media.duration || media.time, Math.max(0, media.time));
  const playLabel = media.paused ? 'Phát' : 'Tạm dừng';
  const FeedbackIcon = feedback?.action ? feedbackIcons[feedback.action] : null;

  return (
    <div ref={frameRef} className="streamx-player" role="region" aria-label={'Trình phát ' + title} tabIndex={0}
      data-controls={visible} data-fullscreen={fullscreen} data-action-feedback={Boolean(FeedbackIcon)} onKeyDown={handleKey} onFocusCapture={reveal}
      onPointerMove={(event) => {
        if (event.pointerType !== 'mouse') return;
        const prev = lastPointer.current;
        if (prev && Math.abs(event.clientX - prev.x) < 1 && Math.abs(event.clientY - prev.y) < 1) return;
        lastPointer.current = { x: event.clientX, y: event.clientY };
        reveal();
      }}
      onPointerDown={startTap} onPointerUp={finishTap} onPointerCancel={() => { pressed.current = null; }}>
      {children}
      <div className="streamx-playback-heading">
        <Link href={backHref} aria-label="Quay lại chi tiết phim"><ArrowLeft aria-hidden="true" /></Link>
        <span>{title} · {episode}</span>
      </div>
      <div className="streamx-playback-center">
        <button type="button" aria-label="Lùi 10 giây" disabled={!media.duration} onClick={() => skip(-10)}><RotateCcw aria-hidden="true" />10</button>
        <button type="button" className="streamx-center-play" aria-label={playLabel} onClick={togglePlayback}>
          {media.paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
        </button>
        <button type="button" aria-label="Tiến 10 giây" disabled={!media.duration} onClick={() => skip(10)}><RotateCw aria-hidden="true" />10</button>
      </div>
      {(buffering || media.seeking) && <span className="streamx-playback-spinner" role="status" aria-label="Đang tải video" />}
      {feedback && (
        <div key={feedback.id} className="streamx-playback-feedback" data-action={Boolean(FeedbackIcon)} role="status">
          <span>{FeedbackIcon && <FeedbackIcon aria-hidden="true" />}{feedback.text}</span>
        </div>
      )}
      {notice && <p role="status" className="streamx-playback-notice">{notice}</p>}
      {resumeNotice}
      {sponsorLabel && !autoSkipSponsor && (
        <button
          type="button"
          onClick={() => {
            const video = videoRef.current;
            if (!video) return;
            try {
              video.currentTime = activeSkipRange
                ? activeSkipRange.end
                : Math.min(video.duration || video.currentTime + 5, video.currentTime + 5);
              setNotice('Đã bỏ qua nhà tài trợ');
            } catch { /* Ignore seek errors when source is unavailable. */ }
          }}
          className="absolute right-3 bottom-16 sm:right-4 sm:bottom-20 z-30 inline-flex items-center rounded-lg border border-white/15 bg-black/25 px-2.5 py-1 text-[11px] font-medium text-zinc-300/90 backdrop-blur-sm transition-colors hover:bg-black/45 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-zinc-300 active:scale-95 sm:px-3 sm:py-1.5 sm:text-xs"
        >
          Bỏ qua nhà tài trợ
        </button>
      )}
      {nextHref && (media.ended || (media.duration > 0 && media.time >= Math.max(1, media.duration - 30))) && <NextEpisode href={nextHref} ended={media.ended} />}
      <div className="streamx-playback-controls" onPointerDown={reveal}>
        <SeekBar time={time} duration={media.duration} buffered={media.buffered} onSeek={seek} onStep={skip} onDragChange={(value) => { setDragging(value); reveal(); }} />
        <div className="streamx-playback-actions">
          <button type="button" className="streamx-playback-inline-play" aria-label={playLabel} onClick={togglePlayback}>
            {media.paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>
          <button type="button" className="streamx-inline-skip" aria-label="Lùi 10 giây" disabled={!media.duration} onClick={() => skip(-10)}>
            <RotateCcw aria-hidden="true" /><span aria-hidden="true">10</span>
          </button>
          <button type="button" className="streamx-inline-skip" aria-label="Tiến 10 giây" disabled={!media.duration} onClick={() => skip(10)}>
            <RotateCw aria-hidden="true" /><span aria-hidden="true">10</span>
          </button>
          <VolumeControl volume={media.volume} muted={media.muted} onMute={toggleMute} onVolume={changeVolume} />
          <span className="streamx-playback-time">{formatWatchTime(time)} / {media.duration ? formatWatchTime(media.duration) : '—'}</span>
          <div className="streamx-playback-right">
            <PlaybackSettings open={settingsOpen} onToggle={() => { setSettingsOpen(!settingsOpen); reveal(); }} rate={media.rate} onRate={changeRate}
              quality={quality} audio={audio} sourceControls={sourceControls}
              autoSkipSponsor={autoSkipSponsor} onToggleAutoSkipSponsor={onToggleAutoSkipSponsor}
              subtitles={{ options: media.subtitleOptions, selected: media.subtitleIndex,
                onSelect: (index) => {
                  const video = videoRef.current as PlayerVideo | null;
                  subtitleTracks(video).forEach((track, item) => { track.mode = index === item ? 'showing' : 'disabled'; });
                  setMedia(readMedia(video ?? undefined));
                } }} />
            {media.pip && <button type="button" className="streamx-playback-pip" aria-pressed={media.pipActive} aria-label={media.pipActive ? 'Đóng cửa sổ video nổi' : 'Mở cửa sổ video nổi'} onClick={togglePip}><PictureInPicture2 aria-hidden="true" /></button>}
            <button type="button" aria-label={fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'} onClick={toggleFullscreen}>
              {fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
