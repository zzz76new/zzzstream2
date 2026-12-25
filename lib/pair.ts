import { createHash, randomBytes, randomInt } from 'node:crypto';
import { neonQuery, neonWatchSync } from './neonWatchSync';

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const ttl = 180_000;
type Pair = { key: string; expires: number; account?: string };
const shared = globalThis as typeof globalThis & { devPairs?: Map<string, Pair> };
function memory() {
  if (process.env.NODE_ENV === 'production') throw new Error('Database required');
  const pairs = shared.devPairs ??= new Map<string, Pair>();
  for (const [code, pair] of pairs) if (pair.expires <= Date.now()) pairs.delete(code);
  return pairs;
}

async function sql(statement: string, args: string[]) {
  if (!url) throw new Error('Database required');
  let rows = await neonQuery(url, statement, args);
  if (!rows) {
    await neonQuery(url, 'CREATE TABLE IF NOT EXISTS streamx_pairs (code text PRIMARY KEY, device text UNIQUE NOT NULL, expires timestamptz NOT NULL, account text)');
    rows = await neonQuery(url, statement, args);
  }
  if (!rows) throw new Error('Pair storage unavailable');
  return rows[0]?.payload;
}

const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createPair() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = Array.from({length: 6}, () => alphabet[randomInt(alphabet.length)]).join('');
  const token = randomBytes(32).toString('hex');
  const key = digest(token);
  const expires = Date.now() + ttl;
  if (url) {
    if (!await neonWatchSync(url, 'streamx-pair-create', 'read', [], 60)) return null;
    if (!await sql(`WITH cleanup AS (DELETE FROM streamx_pairs WHERE expires <= now())
      INSERT INTO streamx_pairs(code, device, expires) VALUES ($1,$2,now()+interval '3 minutes')
      ON CONFLICT DO NOTHING RETURNING code AS payload`, [code,key])) return null;
  } else {
    const pairs = memory();
    if (pairs.size >= 250 || pairs.has(code)) return null;
    pairs.set(code, { key, expires });
  }
  return { code, token, expires };
}

export async function approvePair(code: string, account: string) {
  if (!/^[A-Z2-9]{6}$/.test(code)) return false;
  if (url) {
    if (!await neonWatchSync(url, 'streamx-pair-approve', 'read', [], 30)) return false;
    return !!await sql(`UPDATE streamx_pairs SET account=$2 WHERE code=$1 AND expires>now()
      AND account IS NULL RETURNING code AS payload`, [code,account]);
  }
  const pair = memory().get(code);
  if (!pair || pair.account) return false;
  pair.account = account;
  return true;
}

export async function redeemPair(token: string) {
  const key = digest(token);
  if (url) return sql(`DELETE FROM streamx_pairs WHERE device=$1 AND expires>now()
    AND account IS NOT NULL RETURNING account AS payload`, [key]);
  const pairs = memory();
  for (const [code,pair] of pairs) {
    if (pair.key === key && pair.account) {
      pairs.delete(code);
      return pair.account;
    }
  }
}
