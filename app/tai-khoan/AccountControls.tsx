'use client';

import { useSyncExternalStore } from 'react';
import { clearSavedSession } from '@/components/SessionPersistence';
import { syncStateEvent, syncStatus } from '@/lib/deviceSync';

function subscribeSync(callback: () => void) {
  window.addEventListener(syncStateEvent, callback);
  return () => window.removeEventListener(syncStateEvent, callback);
}

export function LogoutButton({ className }: { className: string }) {
  return (
    <button
      type="submit"
      onClick={() => clearSavedSession()}
      className={className}
    >
      Đăng xuất
    </button>
  );
}

export function SyncStatusBadge() {
  const status = useSyncExternalStore(subscribeSync, syncStatus, () => '');
  if (!status) return null;
  return (
    <p className="text-xs font-medium text-[var(--text-muted)]">
      Trạng thái đồng bộ: <span className="text-[var(--text-secondary)]">{status}</span>
    </p>
  );
}
