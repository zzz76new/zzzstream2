'use client';

import { Camera, X } from 'lucide-react';
import jsQR from 'jsqr';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

const PAIR_CODE_PATTERN = /^[A-Z2-9]{6}$/;
const MAX_SCAN_SIZE = 640;

type BarcodeMatch = { rawValue?: string };
type BarcodeDetectorLike = { detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<BarcodeMatch[]> };
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

function extractPairCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  if (PAIR_CODE_PATTERN.test(upper)) return upper;
  try {
    const parsed = new URL(trimmed);
    if (parsed.pathname !== '/tai-khoan') return null;
    const candidate = (parsed.searchParams.get('pair') ?? '').trim().toUpperCase();
    return PAIR_CODE_PATTERN.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function readIsTv() {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    document.documentElement.classList.contains('is-tv') ||
    /ZzzStreamTV|Android TV|Leanback/i.test(navigator.userAgent)
  );
}

const noopSubscribe = () => () => {};

function getCameraErrorMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Chưa được cấp quyền camera. Hãy cho phép camera trong cài đặt (hoặc nếu đang dùng app Mobile bản cũ, hãy nhập 6 ký tự dưới mã QR trên TV hay quét bằng camera mặc định của điện thoại).';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Không tìm thấy camera trên thiết bị này. Hãy nhập mã 6 ký tự bên trên.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.';
  }
  return 'Không mở được camera trực tiếp trên thiết bị/bản app này. Bạn hãy nhập 6 ký tự dưới mã QR trên TV hoặc quét bằng camera mặc định của điện thoại.';
}

export default function QrPairForm({
  action,
  initialCode,
  result,
  buttonClassName,
}: {
  action: (form: FormData) => void | Promise<void>;
  initialCode: string;
  result?: string;
  buttonClassName: string;
}) {
  const isTv = useSyncExternalStore(noopSubscribe, readIsTv, () => false);
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [scanNotice, setScanNotice] = useState('');
  const [scanError, setScanError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const closedRef = useRef(true);

  const stopScanner = useCallback(() => {
    closedRef.current = true;
    if (timerRef.current !== undefined) {
      window.clearInterval(timerRef.current);
      timerRef.current = undefined;
    }
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    setStarting(false);
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, [stopScanner]);

  useEffect(() => {
    if (!scanning) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    closedRef.current = false;
    let busy = false;

    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    let detector: BarcodeDetectorLike | null = null;
    if (ctor) {
      try {
        detector = new ctor({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
    }

    async function begin() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setScanError('Thiết bị hoặc bản app hiện tại chưa hỗ trợ mở camera trực tiếp. Bạn hãy nhập 6 ký tự dưới mã QR trên TV hoặc quét bằng camera mặc định của điện thoại.');
          stopScanner();
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled || closedRef.current) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        streamRef.current = stream;
        if (!videoRef.current) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (cancelled || closedRef.current) return;
        setStarting(false);

        const canvas = canvasRef.current ?? document.createElement('canvas');
        canvasRef.current = canvas;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        timerRef.current = window.setInterval(async () => {
          if (busy || cancelled || closedRef.current) return;
          const activeVideo = videoRef.current;
          if (!activeVideo || activeVideo.readyState < 2 || activeVideo.videoWidth === 0) return;
          busy = true;
          try {
            let found: string | null = null;
            if (detector) {
              try {
                const matches = await detector.detect(activeVideo);
                for (const item of matches) {
                  if (item.rawValue) {
                    const parsed = extractPairCode(item.rawValue);
                    if (parsed) {
                      found = parsed;
                      break;
                    }
                  }
                }
              } catch {
                detector = null;
              }
            }
            if (!found && ctx) {
              const scale = Math.min(1, MAX_SCAN_SIZE / Math.max(activeVideo.videoWidth, activeVideo.videoHeight));
              const w = Math.max(1, Math.round(activeVideo.videoWidth * scale));
              const h = Math.max(1, Math.round(activeVideo.videoHeight * scale));
              if (canvas.width !== w) canvas.width = w;
              if (canvas.height !== h) canvas.height = h;
              ctx.drawImage(activeVideo, 0, 0, w, h);
              const frame = ctx.getImageData(0, 0, w, h);
              const decoded = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' });
              if (decoded?.data) found = extractPairCode(decoded.data);
            }
            if (found && !cancelled && !closedRef.current) {
              setCode(found);
              setScanError('');
              setScanNotice(`Đã quét mã ${found}. Kiểm tra trùng với mã trên TV rồi bấm Xác nhận ghép nối.`);
              stopScanner();
            }
          } finally {
            busy = false;
          }
        }, 180);
      } catch (error) {
        if (!cancelled) {
          setScanError(getCameraErrorMessage(error));
          stopScanner();
        }
      }
    }

    void begin();
    return () => {
      cancelled = true;
      if (timerRef.current !== undefined) {
        window.clearInterval(timerRef.current);
        timerRef.current = undefined;
      }
    };
  }, [scanning, stopScanner]);

  function openScanner() {
    setScanError('');
    setScanNotice('');
    setStarting(true);
    setScanning(true);
  }

  // Pairing confirmation belongs strictly on phones/desktops; hide the entire card on Android TV.
  if (isTv) return null;

  return (
    <form action={action} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <label htmlFor="code" className="block font-semibold">Ghép nối TV</label>
      <p className="text-sm text-[var(--text-secondary)]">
        Chỉ xác nhận nếu mã trùng với mã trên TV của bạn. TV sẽ đăng nhập vào tài khoản này.
      </p>

      <input
        id="code"
        name="code"
        required
        pattern="[a-zA-Z2-9]{6}"
        maxLength={6}
        value={code}
        onChange={(event) => {
          setCode(event.target.value.toUpperCase());
          if (scanNotice) setScanNotice('');
        }}
        className="min-h-12 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-base uppercase tracking-widest tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:bg-[var(--bg-surface)]"
        placeholder="Mã 6 ký tự"
      />

      {scanning && (
        <div className="space-y-2 rounded-xl border border-[var(--border-strong)] bg-black p-2.5">
          <div className="relative overflow-hidden rounded-lg bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              aria-label="Camera quét mã QR trên TV"
              className="aspect-square max-h-72 w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <div className="h-44 w-44 rounded-2xl border-2 border-[#e50914] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            </div>
            {starting && (
              <p role="status" className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs font-medium text-white">
                Đang mở camera…
              </p>
            )}
          </div>
          <p className="text-center text-xs text-zinc-300">Đưa mã QR trên màn hình TV vào khung đỏ</p>
          <button
            type="button"
            onClick={stopScanner}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Đóng camera</span>
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        {!isTv && !scanning && (
          <button
            type="button"
            onClick={openScanner}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-control)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-control-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:w-auto"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Quét mã QR</span>
          </button>
        )}
        <button type="submit" className={buttonClassName}>Xác nhận ghép nối</button>
      </div>

      {scanError && <p role="alert" className="text-sm text-[var(--accent-soft-text)]">{scanError}</p>}
      {scanNotice && <p role="status" className="text-sm text-[var(--text-primary)]">{scanNotice}</p>}
      {result && (
        <p role="status" className="text-sm text-[var(--text-primary)]">
          {result === 'ok' ? 'Đã xác nhận ghép nối.' : 'Không thể xác nhận. Hãy kiểm tra mã và thử lại.'}
        </p>
      )}
    </form>
  );
}
