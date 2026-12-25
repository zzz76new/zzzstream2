import { idPattern } from './account';
import { deleteAccountPin, getPinHash, pinPattern, setInitialAccountPin, updateAccountPin } from './accountPin';
import { neonQuery } from './neonWatchSync';

export interface ManagedAccount {
  id: string;
  note: string;
  blocked: boolean;
  createdAt: number;
  lastLoginAt: number;
  hasPin: boolean;
  pinUpdatedAt: number | null;
}

type DevAccountRow = {
  createdAt: number;
  lastLoginAt: number;
  blocked: boolean;
  note: string;
};

const ACCOUNTS_SCHEMA = `
CREATE TABLE IF NOT EXISTS streamx_accounts (
  account_id text PRIMARY KEY,
  created_at bigint NOT NULL,
  last_login_at bigint NOT NULL,
  blocked boolean NOT NULL DEFAULT false,
  note text NOT NULL DEFAULT ''
)
`;

const PINS_SCHEMA = `
CREATE TABLE IF NOT EXISTS streamx_account_pins (
  account_id text PRIMARY KEY,
  pin_hash text NOT NULL,
  updated_at bigint NOT NULL
)
`;

const shared = globalThis as typeof globalThis & {
  devAccounts?: Map<string, DevAccountRow>;
  devAccountPins?: Map<string, string>;
};

function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

function devAccountsStore() {
  if (process.env.NODE_ENV === 'production') throw new Error('Database required');
  shared.devAccounts ??= new Map<string, DevAccountRow>();
  return shared.devAccounts;
}

function normalizeNote(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 80);
}

let initPromise: Promise<unknown> | undefined;

async function ensureTables(url: string) {
  initPromise ??= Promise.all([
    neonQuery(url, ACCOUNTS_SCHEMA),
    neonQuery(url, PINS_SCHEMA),
  ]).finally(() => {
    initPromise = undefined;
  });
  try {
    await initPromise;
  } catch {
    // Another instance may have created the tables concurrently.
  }
}

async function runQuery(url: string, sql: string, params: string[] = []) {
  let rows = await neonQuery(url, sql, params);
  if (rows === null) {
    await ensureTables(url);
    rows = await neonQuery(url, sql, params);
  }
  if (rows === null) throw new Error('Account storage unavailable');
  return rows;
}

export async function recordAccountLogin(accountId: string): Promise<void> {
  if (!idPattern.test(accountId)) return;
  const now = Date.now();
  const url = getDatabaseUrl();
  if (!url) {
    const store = devAccountsStore();
    const existing = store.get(accountId);
    store.set(accountId, {
      createdAt: existing?.createdAt ?? now,
      lastLoginAt: now,
      blocked: existing?.blocked ?? false,
      note: existing?.note ?? '',
    });
    return;
  }
  await runQuery(
    url,
    `INSERT INTO streamx_accounts (account_id, created_at, last_login_at, blocked, note)
     VALUES ($1, $2::bigint, $2::bigint, false, '')
     ON CONFLICT (account_id) DO UPDATE SET last_login_at = EXCLUDED.last_login_at
     RETURNING account_id AS payload`,
    [accountId, String(now)],
  );
}

export async function isAccountBlocked(accountId: string): Promise<boolean> {
  if (!idPattern.test(accountId)) return false;
  const url = getDatabaseUrl();
  if (!url) return Boolean(devAccountsStore().get(accountId)?.blocked);
  const rows = await runQuery(
    url,
    `SELECT CASE WHEN blocked THEN '1' ELSE '0' END AS payload
     FROM streamx_accounts
     WHERE account_id = $1
     LIMIT 1`,
    [accountId],
  );
  return rows[0]?.payload === '1';
}

export async function listManagedAccounts(): Promise<ManagedAccount[]> {
  const url = getDatabaseUrl();
  if (!url) {
    const accounts = devAccountsStore();
    const pins = shared.devAccountPins ?? new Map<string, string>();
    const ids = new Set<string>([...accounts.keys(), ...pins.keys()]);
    const list: ManagedAccount[] = [];
    for (const id of ids) {
      const row = accounts.get(id);
      const hasPin = pins.has(id);
      list.push({
        id,
        note: row?.note ?? '',
        blocked: Boolean(row?.blocked),
        createdAt: row?.createdAt ?? 0,
        lastLoginAt: row?.lastLoginAt ?? 0,
        hasPin,
        pinUpdatedAt: hasPin ? row?.lastLoginAt ?? Date.now() : null,
      });
    }
    return list.sort((a, b) => (b.lastLoginAt || b.pinUpdatedAt || 0) - (a.lastLoginAt || a.pinUpdatedAt || 0) || a.id.localeCompare(b.id));
  }

  const rows = await runQuery(
    url,
    `SELECT jsonb_build_object(
       'id', COALESCE(a.account_id, p.account_id),
       'note', COALESCE(a.note, ''),
       'blocked', COALESCE(a.blocked, false),
       'createdAt', COALESCE(a.created_at, 0),
       'lastLoginAt', COALESCE(a.last_login_at, 0),
       'hasPin', (p.account_id IS NOT NULL),
       'pinUpdatedAt', p.updated_at
     )::text AS payload
     FROM streamx_accounts a
     FULL OUTER JOIN streamx_account_pins p ON a.account_id = p.account_id
     ORDER BY GREATEST(COALESCE(a.last_login_at, 0), COALESCE(p.updated_at, 0)) DESC, COALESCE(a.account_id, p.account_id) ASC
     LIMIT 500`,
  );

  return rows
    .map((row) => {
      try {
        return JSON.parse(row.payload) as ManagedAccount;
      } catch {
        return null;
      }
    })
    .filter((entry): entry is ManagedAccount => entry !== null);
}

export async function createManagedAccount(
  accountId: string,
  note: string,
  pin?: string,
): Promise<{ ok: true } | { ok: false; reason: 'invalid_id' | 'invalid_pin' | 'exists' }> {
  if (!idPattern.test(accountId)) return { ok: false, reason: 'invalid_id' };
  const cleanPin = (pin ?? '').trim();
  if (cleanPin && !pinPattern.test(cleanPin)) return { ok: false, reason: 'invalid_pin' };
  const cleanNote = normalizeNote(note);
  const now = Date.now();
  const url = getDatabaseUrl();

  if (!url) {
    const store = devAccountsStore();
    if (store.has(accountId) || (await getPinHash(accountId)) !== null) {
      return { ok: false, reason: 'exists' };
    }
    store.set(accountId, { createdAt: now, lastLoginAt: 0, blocked: false, note: cleanNote });
    if (cleanPin) await setInitialAccountPin(accountId, cleanPin);
    return { ok: true };
  }

  if ((await getPinHash(accountId)) !== null) {
    return { ok: false, reason: 'exists' };
  }

  const inserted = await runQuery(
    url,
    `INSERT INTO streamx_accounts (account_id, created_at, last_login_at, blocked, note)
     VALUES ($1, $2::bigint, 0, false, $3)
     ON CONFLICT (account_id) DO NOTHING
     RETURNING account_id AS payload`,
    [accountId, String(now), cleanNote],
  );
  if (!inserted.length) return { ok: false, reason: 'exists' };
  if (cleanPin) await updateAccountPin(accountId, cleanPin);
  return { ok: true };
}

export async function updateManagedAccountNote(accountId: string, note: string): Promise<void> {
  if (!idPattern.test(accountId)) throw new Error('Invalid ID');
  const cleanNote = normalizeNote(note);
  const now = Date.now();
  const url = getDatabaseUrl();
  if (!url) {
    const store = devAccountsStore();
    const existing = store.get(accountId);
    store.set(accountId, {
      createdAt: existing?.createdAt ?? now,
      lastLoginAt: existing?.lastLoginAt ?? 0,
      blocked: existing?.blocked ?? false,
      note: cleanNote,
    });
    return;
  }
  await runQuery(
    url,
    `INSERT INTO streamx_accounts (account_id, created_at, last_login_at, blocked, note)
     VALUES ($1, $2::bigint, 0, false, $3)
     ON CONFLICT (account_id) DO UPDATE SET note = EXCLUDED.note
     RETURNING account_id AS payload`,
    [accountId, String(now), cleanNote],
  );
}

export async function setManagedAccountBlocked(accountId: string, blocked: boolean): Promise<void> {
  if (!idPattern.test(accountId)) throw new Error('Invalid ID');
  const now = Date.now();
  const url = getDatabaseUrl();
  if (!url) {
    const store = devAccountsStore();
    const existing = store.get(accountId);
    store.set(accountId, {
      createdAt: existing?.createdAt ?? now,
      lastLoginAt: existing?.lastLoginAt ?? 0,
      blocked,
      note: existing?.note ?? '',
    });
    return;
  }
  await runQuery(
    url,
    `INSERT INTO streamx_accounts (account_id, created_at, last_login_at, blocked, note)
     VALUES ($1, $2::bigint, 0, $3::boolean, '')
     ON CONFLICT (account_id) DO UPDATE SET blocked = EXCLUDED.blocked
     RETURNING account_id AS payload`,
    [accountId, String(now), blocked ? 'true' : 'false'],
  );
}

export async function deleteManagedAccount(accountId: string): Promise<void> {
  if (!idPattern.test(accountId)) throw new Error('Invalid ID');
  const url = getDatabaseUrl();
  await deleteAccountPin(accountId);
  if (!url) {
    devAccountsStore().delete(accountId);
    return;
  }
  await runQuery(
    url,
    'DELETE FROM streamx_accounts WHERE account_id = $1 RETURNING account_id AS payload',
    [accountId],
  );
}
