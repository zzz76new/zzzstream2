'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

function Countdown({ href }: { href: string }) {
  const router = useRouter();
  const [seconds, setSeconds] = useState(8);
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    if (cancelled) return;
    const deadline = Date.now() + 8000;
    const interval = window.setInterval(() => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), 250);
    const timeout = window.setTimeout(() => router.push(href), 8000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [cancelled, href, router]);

  return cancelled ? null : (
    <>
      <span role="status">Tự chuyển sau {seconds}s</span>
      <button type="button" onClick={() => setCancelled(true)}>Hủy</button>
    </>
  );
}

export default function NextEpisode({ href, ended }: { href: string; ended: boolean }) {
  return (
    <div className="streamx-next-panel">
      <Link href={href}>Tập tiếp theo →</Link>
      {ended && <Countdown href={href} />}
    </div>
  );
}
