import sponsorDb from './sponsorFingerprints.json';

type Hash64 = [number, number];

interface VisualPattern {
  label: string;
  hashes: Hash64[];
}

export interface VisualSponsorMatch {
  label: string;
  distance: number;
}

const MAX_HAMMING_DISTANCE = 8;

function parseHex64(hex: string): Hash64 | null {
  const clean = hex.trim().toLowerCase().replace(/^0x/, '').padStart(16, '0');
  if (!/^[0-9a-f]{16}$/.test(clean)) return null;
  const hi = Number.parseInt(clean.slice(0, 8), 16) >>> 0;
  const lo = Number.parseInt(clean.slice(8, 16), 16) >>> 0;
  return [hi, lo];
}

function popcount32(value: number): number {
  let x = value >>> 0;
  let count = 0;
  while (x !== 0) {
    x &= x - 1;
    count++;
  }
  return count;
}

function hammingDistance(a: Hash64, b: Hash64): number {
  return popcount32((a[0] ^ b[0]) >>> 0) + popcount32((a[1] ^ b[1]) >>> 0);
}

const VISUAL_PATTERNS: VisualPattern[] = (() => {
  const raw = (sponsorDb as { patterns?: Array<{ label?: string; frameHashes?: string[] }> }).patterns;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((pattern) => {
      const hashes = (pattern.frameHashes ?? [])
        .map(parseHex64)
        .filter((value): value is Hash64 => value !== null);
      return { label: pattern.label || 'nhà tài trợ', hashes };
    })
    .filter((entry) => entry.hashes.length > 0);
})();

function computeDHash(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, video: HTMLVideoElement): Hash64 | null {
  if (video.videoWidth < 16 || video.videoHeight < 16) return null;
  ctx.drawImage(video, 0, 0, 9, 8);
  const { data } = ctx.getImageData(0, 0, 9, 8);
  const gray = new Float32Array(72);
  for (let i = 0; i < 72; i++) {
    const o = i * 4;
    gray[i] = data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114;
  }
  let hi = 0;
  let lo = 0;
  let idx = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (gray[y * 9 + x] > gray[y * 9 + x + 1]) {
        if (idx < 32) {
          hi |= 1 << (31 - idx);
        } else {
          lo |= 1 << (63 - idx);
        }
      }
      idx++;
    }
  }
  return [hi >>> 0, lo >>> 0];
}

export function hasVisualSponsorPatterns(): boolean {
  return VISUAL_PATTERNS.length > 0;
}

export function createVisualSponsorDetector() {
  if (typeof document === 'undefined' || !VISUAL_PATTERNS.length) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 9;
  canvas.height = 8;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  let disabledForCors = false;

  return {
    check(video: HTMLVideoElement): VisualSponsorMatch | null {
      if (disabledForCors || video.paused || video.ended || video.readyState < 2) return null;
      let frameHash: Hash64 | null = null;
      try {
        frameHash = computeDHash(canvas, ctx, video);
      } catch {
        // Cross-origin frame read blocked (tainted canvas) — silently stop visual checks.
        disabledForCors = true;
        return null;
      }
      if (frameHash === null) return null;

      let best: VisualSponsorMatch | null = null;
      for (const pattern of VISUAL_PATTERNS) {
        for (const targetHash of pattern.hashes) {
          const distance = hammingDistance(frameHash, targetHash);
          if (distance <= MAX_HAMMING_DISTANCE && (!best || distance < best.distance)) {
            best = { label: pattern.label, distance };
          }
        }
      }
      return best;
    },
  };
}
