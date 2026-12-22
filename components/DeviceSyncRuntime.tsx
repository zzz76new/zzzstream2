'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { startDeviceSync } from '@/lib/deviceSync';

export default function DeviceSyncRuntime() {
  const pathname = usePathname();
  useEffect(() => startDeviceSync(), [pathname]);
  return null;
}
