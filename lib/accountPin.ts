import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { neonQuery } from './neonWatchSync';

export const pinPattern = /^\d{4,6}$/;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS streamx_account_pins (
  account_id text PRIMARY KEY,
  pin_hash text NOT NULL,
  updated_at bigint NOT NULL
)
`;

const shared = globalThis as typeof globalThis & { devAccountPins?: Map<string, string> };

function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

function devStore() {
  if (process.env.NODE_ENV === 'production') throw new Error('Database required');
  shared.devAccountPins ??= new Map<string, string>();
  return shared.devAccountPins;
}

export function hashPin(pin: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(pin, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPinHash(pin: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(hex)) return false;
  const derived = scryptSync(pin, salt, 32);
  const expected = Buffer.from(hex, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

let initPromise: Promise<unknown> | undefined;

async function runPinQuery(url: string, sql: string, params: string[]) {
  let rows = await neonQuery(url, sql, params);
  if (rows === null) {
    initPromise ??= neonQuery(url, SCHEMA).finally(() => {
      initPromise = undefined;
    });
    try {
      await initPromise;
    } catch {
      // Another instance may have created the table concurrently.
    }
    rows = await neonQuery(url, sql, params);
  }
  if (rows === null) throw new Error('PIN storage unavailable');
  return rows;
}

export async function getPinHash(accountId: string): Promise<string | null> {
  const url = getDatabaseUrl();
  if (!url) return devStore().get(accountId) ?? null;
  const rows = await runPinQuery(
    url,
    'SELECT pin_hash AS payload FROM streamx_account_pins WHERE account_id = $1 LIMIT 1',
    [accountId],
  );
  return rows[0]?.payload ?? null;
}

export async function hasAccountPin(accountId: string): Promise<boolean> {
  return (await getPinHash(accountId)) !== null;
}

export async function verifyAccountPin(accountId: string, pin: string): Promise<'unset' | 'ok' | 'invalid'> {
  const stored = await getPinHash(accountId);
  if (stored === null) return 'unset';
  if (!pinPattern.test(pin)) return 'invalid';
  return verifyPinHash(pin, stored) ? 'ok' : 'invalid';
}

export async function setInitialAccountPin(accountId: string, pin: string): Promise<boolean> {
  if (!pinPattern.test(pin)) return false;
  const hashed = hashPin(pin);
  const url = getDatabaseUrl();
  if (!url) {
    const store = devStore();
    if (store.has(accountId)) return false;
    store.set(accountId, hashed);
    return true;
  }
  const rows = await runPinQuery(
    url,
    `INSERT INTO streamx_account_pins (account_id, pin_hash, updated_at)
     VALUES ($1, $2, $3::bigint)
     ON CONFLICT (account_id) DO NOTHING
     RETURNING account_id AS payload`,
    [accountId, hashed, String(Date.now())],
  );
  return rows.length > 0;
}

export async function updateAccountPin(accountId: string, newPin: string): Promise<void> {
  if (!pinPattern.test(newPin)) throw new Error('Invalid PIN');
  const hashed = hashPin(newPin);
  const url = getDatabaseUrl();
  if (!url) {
    devStore().set(accountId, hashed);
    return;
  }
  await runPinQuery(
    url,
    `INSERT INTO streamx_account_pins (account_id, pin_hash, updated_at)
     VALUES ($1, $2, $3::bigint)
     ON CONFLICT (account_id) DO UPDATE SET pin_hash = EXCLUDED.pin_hash, updated_at = EXCLUDED.updated_at
     RETURNING account_id AS payload`,
    [accountId, hashed, String(Date.now())],
  );
}

export async function deleteAccountPin(accountId: string): Promise<void> {
  const url = getDatabaseUrl();
  if (!url) {
    devStore().delete(accountId);
    return;
  }
  await runPinQuery(
    url,
    'DELETE FROM streamx_account_pins WHERE account_id = $1 RETURNING account_id AS payload',
    [accountId],
  );
}
