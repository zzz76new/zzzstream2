'use client';

import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import icon from '@/app/icon.png';

const INTRO_KEY = 'streamx:brand-intro:v8';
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
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioPlayingRef = useRef(false);
  const unlockedAtRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);
  const finishTimerRef = useRef<number | undefined>(undefined);
  const doneRef = useRef(false);

  const clearPendingClass = useCallback(() => {
    document.documentElement.classList.remove('zzz-intro-pending');
  }, []);

  const stopAudio = useCallback(() => {
    audioPlayingRef.current = false;
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore cleanup errors on detached media elements.
      }
    }
    const ctx = audioCtxRef.current;
    if (ctx) {
      audioCtxRef.current = null;
      ctx.close().catch(() => {});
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
    audioPlayingRef.current = false;
    startedAtRef.current = performance.now();
    setVisible(true);

    const revealFrame = requestAnimationFrame(() => {
      clearPendingClass();
    });

    finishTimerRef.current = window.setTimeout(finishNow, INTRO_DURATION_MS + 140);

    return () => {
      cancelAnimationFrame(revealFrame);
      window.clearTimeout(finishTimerRef.current);
      clearPendingClass();
      stopAudio();
    };
  }, [clearPendingClass, finishNow, stopAudio]);

  // Play synchronized audio at maximum volume alongside the 4D intro
  useEffect(() => {
    if (!visible) return;
    const audio = audioRef.current;
    if (!audio) return;

    let cancelled = false;
    let unlockCleanup: (() => void) | undefined;

    const tryWebAudioFallback = async () => {
      if (cancelled || doneRef.current || audioPlayingRef.current) return false;
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        if (ctx.state !== 'running' || cancelled || doneRef.current) {
          ctx.close().catch(() => {});
          if (audioCtxRef.current === ctx) audioCtxRef.current = null;
          return false;
        }
        const resp = await fetch('/intro-sound.mp3');
        if (!resp.ok || cancelled || doneRef.current) return false;
        const buf = await ctx.decodeAudioData(await resp.arrayBuffer());
        if (cancelled || doneRef.current || audioPlayingRef.current) return false;
        const elapsed = Math.max(0, (performance.now() - startedAtRef.current) / 1000);
        if (elapsed >= buf.duration - 0.15) return false;
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = INTRO_AUDIO_VOLUME;
        src.buffer = buf;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(0, elapsed);
        audioPlayingRef.current = true;
        return true;
      } catch {
        return false;
      }
    };

    const startAudio = (syncElapsed: boolean) => {
      if (cancelled || doneRef.current || audioPlayingRef.current) return;
      try {
        audio.muted = false;
        audio.volume = INTRO_AUDIO_VOLUME;
        if (syncElapsed && audio.readyState >= 1) {
          const elapsed = (performance.now() - startedAtRef.current) / 1000;
          if (elapsed >= 3.15) return;
          if (elapsed > 0.04 && Number.isFinite(elapsed)) {
            audio.currentTime = elapsed;
          }
        }
        const promise = audio.play();
        if (promise && typeof promise.then === 'function') {
          promise
            .then(() => {
              if (cancelled) return;
              audioPlayingRef.current = true;
            })
            .catch(async () => {
              if (cancelled || doneRef.current) return;
              const startedViaWebAudio = await tryWebAudioFallback();
              if (startedViaWebAudio || cancelled || doneRef.current || unlockCleanup) return;
              // Silent gesture unlock if browser autoplay policy blocks sound before first interaction
              const unlock = () => {
                unlockedAtRef.current = performance.now();
                cleanupUnlock();
                startAudio(true);
              };
              const cleanupUnlock = () => {
                window.removeEventListener('pointerdown', unlock, true);
                window.removeEventListener('touchstart', unlock, true);
                window.removeEventListener('keydown', unlock, true);
                unlockCleanup = undefined;
              };
              unlockCleanup = cleanupUnlock;
              window.addEventListener('pointerdown', unlock, { capture: true, once: true });
              window.addEventListener('touchstart', unlock, { capture: true, once: true });
              window.addEventListener('keydown', unlock, { capture: true, once: true });
            });
        }
      } catch {
        // Keep visual intro smooth if audio fails.
      }
    };

    const onCanPlay = () => {
      if (!audioPlayingRef.current && audio.paused) {
        startAudio(true);
      }
    };
    audio.addEventListener('canplay', onCanPlay, { once: true });

    startAudio(false);

    return () => {
      cancelled = true;
      audio.removeEventListener('canplay', onCanPlay);
      unlockCleanup?.();
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismiss();
      } else if (
        (event.key === 'Enter' || event.key === ' ') &&
        audioPlayingRef.current &&
        performance.now() - unlockedAtRef.current >= 400
      ) {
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
        // Do not immediately close intro if this click just unlocked blocked audio
        if (!audioPlayingRef.current || performance.now() - unlockedAtRef.current < 450) return;
        dismiss();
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

      {/* Cinematic shockwaves synchronized with intro audio peaks */}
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
