'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { startDeviceSync } from '@/lib/deviceSync';
import { SESSION_RESTORED_EVENT } from './SessionPersistence';

export default function DeviceSyncRuntime() {
  const pathname = usePathname();
  useEffect(() => {
    let cleanup = startDeviceSync();
    const onRestored = () => {
      cleanup?.();
      cleanup = startDeviceSync();
    };
    window.addEventListener(SESSION_RESTORED_EVENT, onRestored);
    return () => {
      window.removeEventListener(SESSION_RESTORED_EVENT, onRestored);
      cleanup?.();
    };
  }, [pathname]);
  return null;
}
