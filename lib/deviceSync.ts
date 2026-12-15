
'use client';

import { mergeSyncedHistory, progressEvent, type WatchEntry } from './watchHistory';
import { parseSyncEntry, syncBatchSize, syncHistoryLimit, watchIdentity, type SyncEntry } from './syncProtocol';

import { browserAccount } from './browserAccount';
const pendingPrefix = 'streamx:account-pending:v1:';
const endpoint = '/api/watch-sync';
const cadence = 15_000;
export const syncStateEvent = 'streamx:sync-state';
let timer: ReturnType<typeof setTimeout> | undefined;
let busy = false;
let requestedRead = false;
let requestedWrite = false;
let retryAt = 0;
let lastWrite = 0;
let state = 'Đang kết nối…';

function report(value: string) {
  state = value;
  window.dispatchEvent(new Event(syncStateEvent));
}
export function syncStatus() { return state; }

function clearKey(code: string) { return 'streamx:sync-cleared:' + code; }
function clearedAt(code: string) { return Number(localStorage.getItem(clearKey(code))) || 0; }

function queue(code: string, entry: WatchEntry) {
  const valid = parseSyncEntry(entry);
  if (!valid || valid.updatedAt <= clearedAt(code)) return;
  const key = pendingPrefix + code + ':' + watchIdentity(valid);
  const previous = JSON.parse(localStorage.getItem(key) ?? 'null') as SyncEntry | null;
  if (!previous || previous.updatedAt <= valid.updatedAt) localStorage.setItem(key, JSON.stringify(valid));
}

function pending(code: string) {
  const prefix = pendingPrefix + code + ':';
  const rows = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).flatMap(key => {
    if (!key?.startsWith(prefix)) return [];
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const entry = parseSyncEntry(JSON.parse(raw));
    return entry ? [{ key, raw, entry }] : [];
  }).sort((a, b) => b.entry.updatedAt - a.entry.updatedAt);
  for (const row of rows.slice(syncHistoryLimit)) localStorage.removeItem(row.key);
  return rows.slice(0, syncHistoryLimit);
}

function apply(code: string, payload: { entries: SyncEntry[]; clearAt: number }) {
  if (browserAccount() !== code) return;
  const clearAt = Math.max(clearedAt(code), payload.clearAt);
  if (clearAt) {
    localStorage.setItem(clearKey(code), String(clearAt));
    for (const row of pending(code)) if (row.entry.updatedAt <= clearAt) localStorage.removeItem(row.key);
  }
  mergeSyncedHistory(payload.entries.map(entry => parseSyncEntry(entry)).filter((entry): entry is SyncEntry => !!entry), clearAt);
}

function plan(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

async function responseJson(response: Response) {
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error === 'not_configured' ? 'not_configured' : String(response.status));
  }
  return await response.json() as { clearAt: number; entries: SyncEntry[] };
}

export async function syncNow(read = false, immediate = false) {
  requestedRead ||= read;
  requestedWrite ||= immediate;
  const code = browserAccount();
  if (!code || busy) return;
  if (retryAt > Date.now()) {
    plan(retryAt - Date.now());
    return;
  }
  if (!navigator.onLine) {
    report('Đang ngoại tuyến · Đã lưu trên thiết bị');
    return;
  }

  busy = true;
  let sent = false;
  try {
    if (requestedRead) {
      requestedRead = false;
      const response = await fetch(endpoint, { headers: { 'x-streamx-account': code }, cache: 'no-store', signal: AbortSignal.timeout(6500) });
      apply(code, await responseJson(response));
      if (browserAccount() !== code) return;
    }
    const rows = pending(code).slice(0, syncBatchSize);
    const forceWrite = requestedWrite;
    requestedWrite = false;
    if (rows.length && (forceWrite || Date.now() - lastWrite >= cadence)) {
      sent = true;
      lastWrite = Date.now();
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ account: code, entries: rows.map(row => row.entry) }),
        signal: AbortSignal.timeout(6500),
      });
      const payload = await responseJson(response);
      if (browserAccount() !== code) return;
      for (const { key, raw } of rows) if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
      apply(code, payload);
    }
    report('Đã kết nối đồng bộ');
  } catch (error) {
    retryAt = Date.now() + (error instanceof Error && error.message === '429' ? 65_000 : 30_000);
    requestedRead ||= read || !sent;
    report(error instanceof Error && error.message === 'not_configured'
      ? 'Máy chủ chưa cấu hình đồng bộ · Đang lưu trên thiết bị'
      : 'Đang lưu trên thiết bị · Sẽ thử đồng bộ lại');
  } finally {
    busy = false;
    try {
      const active = browserAccount();
      if (active && (requestedRead || pending(active).length)) {
        plan(Math.max(0, retryAt - Date.now(), requestedRead || requestedWrite ? 0 : lastWrite + cadence - Date.now()));
      }
    } catch {
      report('Trình duyệt đang chặn bộ nhớ đồng bộ');
    }
  }
}

export function flushSyncBeacon() {
  try {
    const code = browserAccount();
    if (!code) return;
    const rows = pending(code).slice(0, syncBatchSize);
    if (!rows.length) return;
    // A beacon has no acknowledgement. Keep the queue for the next visit.
    const body = JSON.stringify({ account: code, entries: rows.map(row => row.entry) });
    navigator.sendBeacon?.(endpoint, body);
  } catch { /* Progress is already on this device. */ }
}

export function startDeviceSync() {
  if (!browserAccount()) return;

  function progress(event: Event) {
    try {
      const code = browserAccount();
      if (!code) return;
      queue(code, (event as CustomEvent<WatchEntry>).detail);
      plan(Math.max(0, cadence + lastWrite - Date.now(), retryAt - Date.now()));
    } catch { /* Leave the local history available. */ }
  }
  function online() { retryAt = 0; void syncNow(true, true); }
  function visible() { if (document.visibilityState === 'visible') void syncNow(true, true); }
  window.addEventListener(progressEvent, progress);
  window.addEventListener('online', online);
  window.addEventListener('pagehide', flushSyncBeacon);
  document.addEventListener('visibilitychange', visible);
  void syncNow(true, true);
  return () => {
    clearTimeout(timer);
    window.removeEventListener(progressEvent, progress);
    window.removeEventListener('online', online);
    window.removeEventListener('pagehide', flushSyncBeacon);
    document.removeEventListener('visibilitychange', visible);
  };
}
