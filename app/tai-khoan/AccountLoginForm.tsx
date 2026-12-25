'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';

type Pair = {code: string; token: string; expires: number};

async function post(body: object, signal: AbortSignal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, 15000);
  try {
    const response = await fetch('/api/account/pair', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body), signal: controller.signal,
    });
    if (!response.ok) throw new Error();
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

function PairPanel({retry}: {retry: () => void}) {
  const [pair, setPair] = useState<Pair>();
  const [seconds, setSeconds] = useState(180);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    let clock: ReturnType<typeof setInterval>;
    let timer: ReturnType<typeof setTimeout>;
    async function start() {
      const data: Pair = await post({action: 'create'}, signal);
      if (signal.aborted) return;
      setPair(data);
      const deadline = Date.now() + 180000;
      clock = setInterval(() => {
        const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        setSeconds(left);
        if (!left) {
          clearInterval(clock);
          clearTimeout(timer);
        }
      }, 1000);
      async function poll() {
        if (signal.aborted || Date.now() >= deadline) return;
        try {
          const result = await post({token: data.token}, signal);
          if (signal.aborted) return;
          if (result.ready) return window.location.reload();
          timer = setTimeout(poll, 2500);
        } catch {
          if (!signal.aborted) setError(true);
        }
      }
      timer = setTimeout(poll, 2000);
    }
    start().catch(() => { if (!signal.aborted) setError(true); });
    return () => {
      controller.abort();
      clearInterval(clock);
      clearTimeout(timer);
    };
  }, []);

  if (error || !seconds) return <div role="alert" className="space-y-3">
    <p>{error ? 'Không thể ghép nối. Kiểm tra kết nối và thử lại.' : 'Mã đã hết hạn.'}</p>
    <button className="rounded-xl border px-4 py-3" onClick={retry}>Tạo mã mới</button>
  </div>;
  if (!pair) return <p role="status">Đang tạo mã QR ghép nối…</p>;
  return <section className="space-y-3 rounded-2xl bg-[var(--bg-surface)] p-5 text-center">
    <p>Quét mã bằng điện thoại hoặc nhập mã bên dưới ở mục Tài khoản trên thiết bị đã đăng nhập.</p>
    <QRCodeSVG className="mx-auto max-w-full" size={212} marginSize={4}
      title="Mã ghép nối TV" value={location.origin + '/tai-khoan?pair=' + pair.code} />
    <strong className="block text-3xl tracking-widest">{pair.code}</strong>
    <p className="tabular-nums">Còn {seconds} giây</p>
  </section>;
}

export default function AccountLoginForm({children}: {children: ReactNode}) {
  const [qr, setQr] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return <>
    <div className="flex gap-2">
      {['ID login', 'Mã QR / TV'].map((label,i) =>
        <button key={label} aria-pressed={qr === !!i} onClick={() => setQr(!!i)}
          className="min-h-12 flex-1 rounded-xl border border-[var(--border-subtle)] font-semibold aria-pressed:bg-[var(--accent-solid)]">
          {label}
        </button>)}
    </div>
    {qr ? <PairPanel key={attempt} retry={() => setAttempt(n => n+1)} /> : children}
  </>;
}
