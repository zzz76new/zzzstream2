import { syncHistoryLimit, watchIdentity, type SyncEntry } from './syncProtocol';

const schema = `
CREATE TABLE IF NOT EXISTS streamx_watch_sync (
  sync_key text PRIMARY KEY,
  entries jsonb NOT NULL DEFAULT '{}'::jsonb,
  clear_at bigint NOT NULL DEFAULT 0,
  bucket bigint NOT NULL,
  requests integer NOT NULL
)
`;

// The row lock taken by ON CONFLICT serializes writes, including a concurrent clear.
const exchange = `
INSERT INTO streamx_watch_sync AS history (sync_key, entries, clear_at, bucket, requests)
VALUES (
  $1, CASE WHEN $2 = 'write' THEN $3::jsonb ELSE '{}'::jsonb END,
  CASE WHEN $2 = 'clear' THEN $4::bigint ELSE 0 END,
  floor(extract(epoch from statement_timestamp()) / 60)::bigint, 1
)
ON CONFLICT (sync_key) DO UPDATE SET
  bucket = GREATEST(history.bucket, EXCLUDED.bucket),
  requests = CASE WHEN history.bucket >= EXCLUDED.bucket THEN history.requests + 1 ELSE 1 END,
  clear_at = CASE WHEN $2 = 'clear' THEN GREATEST(
    history.clear_at + 1, $4::bigint,
    (SELECT max((value->>'updatedAt')::bigint) FROM jsonb_each(history.entries))
  ) ELSE history.clear_at END,
  entries = CASE
    WHEN $2 = 'clear' THEN '{}'::jsonb
    WHEN $2 = 'write' THEN COALESCE((
      SELECT jsonb_object_agg(key, value) FROM (
        SELECT key, value FROM (
          SELECT DISTINCT ON (key) key, value FROM (
            SELECT key, value, 0 AS incoming FROM jsonb_each(history.entries)
            UNION ALL
            SELECT key, value, 1 AS incoming FROM jsonb_each(EXCLUDED.entries)
              WHERE (value->>'updatedAt')::bigint > history.clear_at
          ) AS candidates
          ORDER BY key, (value->>'updatedAt')::bigint DESC, incoming
        ) AS latest
        ORDER BY (value->>'updatedAt')::bigint DESC, key
        LIMIT $5::integer
      ) AS trimmed
    ), '{}'::jsonb)
    ELSE history.entries
  END
WHERE history.bucket < EXCLUDED.bucket OR history.requests < $6::integer
RETURNING jsonb_build_object(
  'clearAt', clear_at,
  'entries', CASE WHEN $2 = 'read'
    THEN (SELECT COALESCE(jsonb_agg(value), '[]'::jsonb) FROM jsonb_each(entries))
    ELSE '[]'::jsonb END
)::text AS payload
`;

type SqlResponse = { rows?: { payload: string }[]; code?: string };

async function query(databaseUrl: string, sql: string, params: string[] = []) {
  const database = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || !database.hostname.endsWith('.neon.tech')) {
    throw new Error('Invalid Neon endpoint');
  }
  const proxyHost = database.hostname.replace(/^[^.]+\./, 'api.');
  const response = await fetch('https://' + proxyHost + '/sql', {
    method: 'POST',
    cache: 'no-store',
    signal: AbortSignal.timeout(4200),
    headers: {
      'Content-Type': 'application/json',
      'Neon-Connection-String': databaseUrl,
      'Neon-Raw-Text-Output': 'true',
      'Neon-Array-Mode': 'false',
    },
    body: JSON.stringify({ query: sql, params }),
  });
  const result: SqlResponse = await response.json();
  if (!response.ok) {
    if (result.code === '42P01') return null;
    throw new Error('Neon query failed');
  }
  if (!Array.isArray(result.rows)) throw new Error('Invalid Neon response');
  return result.rows;
}

let initializing: Promise<unknown> | undefined;

export async function neonWatchSync(databaseUrl: string, key: string, action: 'read' | 'write' | 'clear', entries: SyncEntry[], rateLimit = 75) {
  const newest = new Map<string, SyncEntry>();
  for (const entry of entries) {
    const identity = watchIdentity(entry);
    if ((newest.get(identity)?.updatedAt ?? 0) < entry.updatedAt) newest.set(identity, entry);
  }
  const payload = Object.fromEntries(newest);
  const params = [key, action, JSON.stringify(payload), String(Date.now()), String(syncHistoryLimit), String(rateLimit)];
  let result = await query(databaseUrl, exchange, params);
  if (result === null) {
    initializing ??= query(databaseUrl, schema).finally(() => { initializing = undefined; });
    try {
      await initializing;
    } catch {
      // Another cold instance can create the table first. Retry the data query.
    }
    result = await query(databaseUrl, exchange, params);
  }
  if (result === null) throw new Error('Neon sync table unavailable');
  if (!result.length) return null;
  return JSON.parse(result[0].payload) as { clearAt: number; entries: SyncEntry[] };
}

export { query as neonQuery };
