'use client';

import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import icon from '@/app/icon.png';

const INTRO_KEY = 'streamx:brand-intro:v6';
const INTRO_DURATION_MS = 3350;
const INTRO_AUDIO_VOLUME = 1.0;
const DEPTH_LAYERS = [
  { z: -18, opacity: 0.22 },
  { z: -14, opacity: 0.32 },
  { z: -10, opacity: 0.44 },
  { z: -6, opacity: 0.58 },
  { z: -3, opacity: 0.72 },
];

let playedInDocument = false;

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export default function BrandIntro() {
  return usePathname() === '/' ? <HomeIntro /> : null;
}

function HomeIntro() {
  const [visible, setVisible] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [needsAudioGesture, setNeedsAudioGesture] = useState(false);
  const [runId, setRunId] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioBlockedRef = useRef(false);
  const finishTimerRef = useRef<number | undefined>(undefined);
  const doneRef = useRef(false);

  const clearPendingClass = useCallback(() => {
    document.documentElement.classList.remove('zzz-intro-pending');
  }, []);

  const stopAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore cleanup errors on detached media elements.
    }
  }, []);

  const finishNow = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    window.clearTimeout(finishTimerRef.current);
    clearPendingClass();
    stopAudio();
    setVisible(false);
  }, [clearPendingClass, stopAudio]);

  const scheduleFinish = useCallback(() => {
    window.clearTimeout(finishTimerRef.current);
    finishTimerRef.current = window.setTimeout(finishNow, INTRO_DURATION_MS + 140);
  }, [finishNow]);

  const dismiss = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    window.clearTimeout(finishTimerRef.current);
    clearPendingClass();
    setExiting(true);
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      try {
        audio.volume = 0.25;
      } catch {
        // Ignore volume assignment errors.
      }
    }
    window.setTimeout(() => {
      stopAudio();
      setVisible(false);
    }, 220);
  }, [clearPendingClass, stopAudio]);

  useIsomorphicLayoutEffect(() => {
    if (playedInDocument) {
      clearPendingClass();
      return;
    }
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.classList.contains('is-tv')
    ) {
      clearPendingClass();
      return;
    }

    try {
      if (sessionStorage.getItem(INTRO_KEY)) {
        clearPendingClass();
        return;
      }
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      // Blocked storage still allows a single intro per document load.
    }

    playedInDocument = true;
    doneRef.current = false;
    setVisible(true);
    setRunId(1);

    const revealFrame = requestAnimationFrame(() => {
      clearPendingClass();
    });

    scheduleFinish();

    return () => {
      cancelAnimationFrame(revealFrame);
      window.clearTimeout(finishTimerRef.current);
      clearPendingClass();
      stopAudio();
    };
  }, [clearPendingClass, scheduleFinish, stopAudio]);

  // Trigger audio immediately when the intro mounts (and restart cleanly in sync on gesture unlock)
  useEffect(() => {
    if (!visible || runId === 0) return;
    const audio = audioRef.current;
    if (!audio) return;

    let cancelled = false;
    audio.muted = false;
    audio.volume = INTRO_AUDIO_VOLUME;
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore if metadata is not loaded yet.
    }

    const startAudio = () => {
      if (cancelled || doneRef.current) return;
      try {
        audio.muted = false;
        audio.volume = INTRO_AUDIO_VOLUME;
        const promise = audio.play();
        if (promise && typeof promise.then === 'function') {
          promise
            .then(() => {
              if (cancelled) return;
              audioBlockedRef.current = false;
              setNeedsAudioGesture(false);
            })
            .catch(() => {
              if (cancelled || doneRef.current) return;
              audioBlockedRef.current = true;
              setNeedsAudioGesture(true);
            });
        }
      } catch {
        audioBlockedRef.current = true;
        setNeedsAudioGesture(true);
      }
    };

    startAudio();

    return () => {
      cancelled = true;
    };
  }, [visible, runId]);

  const unlockAndReplayWithAudio = useCallback(() => {
    const audio = audioRef.current;
    audioBlockedRef.current = false;
    setNeedsAudioGesture(false);
    setExiting(false);
    doneRef.current = false;
    if (audio) {
      try {
        audio.muted = false;
        audio.volume = INTRO_AUDIO_VOLUME;
        audio.currentTime = 0;
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            audioBlockedRef.current = true;
            setNeedsAudioGesture(true);
          });
        }
      } catch {
        // Ignore audio errors.
      }
    }
    setRunId((n) => n + 1);
    scheduleFinish();
  }, [scheduleFinish]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        if (audioBlockedRef.current && event.key !== 'Escape') {
          event.preventDefault();
          unlockAndReplayWithAudio();
        } else {
          dismiss();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, dismiss, unlockAndReplayWithAudio]);

  if (!visible) return null;

  return (
    <div
      key={runId}
      aria-hidden={!needsAudioGesture}
      className="streamx-intro"
      data-exiting={exiting ? 'true' : undefined}
      onClick={() => {
        if (audioBlockedRef.current) {
          unlockAndReplayWithAudio();
        } else {
          dismiss();
        }
      }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && !doneRef.current) {
          finishNow();
        }
      }}
    >
      <audio
        ref={audioRef}
        src="/intro-sound.mp3"
        preload="auto"
        autoPlay
        playsInline
      />

      {/* 4D ambient crimson core glow */}
      <div className="zzz-i4d-aura" />

      {/* Futuristic 4D perspective horizon grid */}
      <div className="zzz-i4d-grid-wrap">
        <div className="zzz-i4d-grid" />
      </div>

      {/* Cinematic shockwaves synchronized with intro audio peaks (0.0s, 0.55s, 1.95s) */}
      <div className="zzz-i4d-shockwave zzz-i4d-shockwave-1" />
      <div className="zzz-i4d-shockwave zzz-i4d-shockwave-2" />

      {/* Anamorphic horizontal lens flare */}
      <div className="zzz-i4d-flare" />

      {/* 3D/4D orbital space-time rings + extruded original logo */}
      <div className="zzz-i4d-stage">
        <div className="zzz-i4d-ring zzz-i4d-ring-outer" />
        <div className="zzz-i4d-ring zzz-i4d-ring-inner" />

        <div className="zzz-i4d-logo-rig">
          {DEPTH_LAYERS.map((layer) => (
            <div
              key={layer.z}
              className="zzz-i4d-logo-slice"
              style={{
                transform: `translateZ(${layer.z}px)`,
                opacity: layer.opacity,
              }}
            >
              <Image
                src={icon}
                alt=""
                width={160}
                height={160}
                priority
                className="zzz-i4d-logo-img zzz-i4d-logo-img-depth"
              />
            </div>
          ))}

          <div className="zzz-i4d-logo-front">
            <Image
              src={icon}
              alt=""
              width={160}
              height={160}
              priority
              className="zzz-i4d-logo-img"
            />
            <span className="zzz-i4d-sheen" />
          </div>
        </div>

        <div className="zzz-i4d-wordmark">
          <span className="zzz-i4d-wordmark-text">
            Zzz<span className="zzz-i4d-wordmark-accent">Stream</span>
          </span>
          <span className="zzz-i4d-beam" />
        </div>
      </div>

      {needsAudioGesture && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            unlockAndReplayWithAudio();
          }}
          className="zzz-i4d-sound-hint"
        >
          <Volume2 className="size-4 shrink-0" aria-hidden="true" />
          <span>Chạm để bật âm thanh</span>
        </button>
      )}
    </div>
  );
}
