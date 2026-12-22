'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { browserAccount } from '@/lib/browserAccount';

export const SAVED_SESSION_KEY = 'zzzstream:session-backup:v1';
export const SESSION_RESTORED_EVENT = 'zzzstream:session-restored';

interface SavedSession {
  account: string;
  token: string;
}

export function clearSavedSession() {
  try {
    window.localStorage.removeItem(SAVED_SESSION_KEY);
  } catch {
    // Ignore storage errors in restricted WebViews.
  }
}

function readSavedSession(): SavedSession | null {
  try {
    const raw = window.localStorage.getItem(SAVED_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession> | null;
    if (typeof parsed?.account === 'string' && typeof parsed?.token === 'string' && parsed.token.length > 20) {
      return { account: parsed.account, token: parsed.token };
    }
    return null;
  } catch {
    return null;
  }
}

function writeSavedSession(data: SavedSession) {
  try {
    window.localStorage.setItem(SAVED_SESSION_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors.
  }
}

export default function SessionPersistence() {
  const pathname = usePathname();
  const router = useRouter();
  const backedUpForRef = useRef<string>('');
  const restoringRef = useRef<boolean>(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('logged_out') === '1') {
      clearSavedSession();
      backedUpForRef.current = '';
      params.delete('logged_out');
      const nextQuery = params.toString();
      const nextUrl = pathname + (nextQuery ? `?${nextQuery}` : '');
      window.history.replaceState(null, '', nextUrl);
      return;
    }

    const cookieAccount = browserAccount();

    // Case 1: User has an active session cookie -> back up signed token to localStorage
    if (cookieAccount) {
      const existing = readSavedSession();
      if (backedUpForRef.current === cookieAccount && existing?.account === cookieAccount && existing.token) {
        return;
      }
      backedUpForRef.current = cookieAccount;
      fetch('/api/account/session', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { authenticated?: boolean; account?: string; token?: string } | null) => {
          if (data?.authenticated && data.account && data.token) {
            writeSavedSession({ account: data.account, token: data.token });
          }
        })
        .catch(() => {
          backedUpForRef.current = '';
        });
      return;
    }

    // Case 2: WebView dropped cookies on app exit -> automatically restore from signed localStorage backup
    const saved = readSavedSession();
    if (!saved || restoringRef.current) return;
    restoringRef.current = true;

    fetch('/api/account/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ token: saved.token }),
    })
      .then(async (res) => {
        if (res.status === 401) {
          clearSavedSession();
          return null;
        }
        return res.ok ? ((await res.json()) as { restored?: boolean; account?: string; token?: string }) : null;
      })
      .then((data) => {
        if (data?.restored && data.account && data.token) {
          writeSavedSession({ account: data.account, token: data.token });
          backedUpForRef.current = data.account;
          window.dispatchEvent(new Event(SESSION_RESTORED_EVENT));
          window.dispatchEvent(new Event('streamx:watch-change'));
          router.refresh();
        }
      })
      .catch(() => {
        // Offline or transient network error: keep localStorage backup for next launch.
      })
      .finally(() => {
        restoringRef.current = false;
      });
  }, [pathname, router]);

  return null;
}
