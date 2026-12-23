'use client';

import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import icon from '@/app/icon.png';

const INTRO_KEY = 'streamx:brand-intro:v5';
const INTRO_DURATION_MS = 3450;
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
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioBlockedRef = useRef(false);
  const unlockedAtRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);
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

  const dismiss = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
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
    startedAtRef.current = performance.now();
    setVisible(true);

    // Release pending cover right after .streamx-intro paints at opacity: 1
    const revealFrame = requestAnimationFrame(() => {
      clearPendingClass();
    });

    const finishTimer = window.setTimeout(() => {
      doneRef.current = true;
      clearPendingClass();
      stopAudio();
      setVisible(false);
    }, INTRO_DURATION_MS + 120);

    return () => {
      cancelAnimationFrame(revealFrame);
      window.clearTimeout(finishTimer);
      clearPendingClass();
      stopAudio();
    };
  }, [clearPendingClass, stopAudio]);

  // Trigger audio immediately when the intro DOM mounts
  useEffect(() => {
    if (!visible) return;
    const audio = audioRef.current;
    if (!audio) return;

    let unlockCleanup: (() => void) | undefined;

    const tryPlay = (syncElapsed: boolean) => {
      if (doneRef.current || audioRef.current !== audio) return;
      try {
        audio.muted = false;
        audio.volume = INTRO_AUDIO_VOLUME;
        if (syncElapsed) {
          const elapsedSec = (performance.now() - startedAtRef.current) / 1000;
          if (elapsedSec >= 3.15) return;
          if (elapsedSec > 0.05 && Number.isFinite(elapsedSec)) {
            audio.currentTime = elapsedSec;
          }
        }
        const promise = audio.play();
        if (promise && typeof promise.then === 'function') {
          promise
            .then(() => {
              audioBlockedRef.current = false;
            })
            .catch(() => {
              audioBlockedRef.current = true;
              if (unlockCleanup || doneRef.current) return;
              const unlock = () => {
                unlockedAtRef.current = performance.now();
                cleanupUnlock();
                tryPlay(true);
              };
              const cleanupUnlock = () => {
                window.removeEventListener('pointerdown', unlock, true);
                window.removeEventListener('keydown', unlock, true);
                unlockCleanup = undefined;
              };
              unlockCleanup = cleanupUnlock;
              window.addEventListener('pointerdown', unlock, { capture: true, once: true });
              window.addEventListener('keydown', unlock, { capture: true, once: true });
            });
        }
      } catch {
        // Keep visual intro smooth if audio fails.
      }
    };

    tryPlay(false);

    return () => {
      unlockCleanup?.();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, dismiss]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="streamx-intro"
      data-exiting={exiting ? 'true' : undefined}
      onClick={() => {
        if (audioBlockedRef.current || performance.now() - unlockedAtRef.current < 350) return;
        dismiss();
      }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && !doneRef.current) {
          doneRef.current = true;
          clearPendingClass();
          stopAudio();
          setVisible(false);
        }
      }}
    >
      <audio ref={audioRef} src="/intro-sound.mp3" preload="auto" autoPlay playsInline />

      {/* 4D ambient crimson core glow */}
      <div className="zzz-i4d-aura" />

      {/* Futuristic 4D perspective horizon grid */}
      <div className="zzz-i4d-grid-wrap">
        <div className="zzz-i4d-grid" />
      </div>

      {/* Cinematic shockwaves synchronized with intro beats */}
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
    </div>
  );
}
