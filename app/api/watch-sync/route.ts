import { accountHistoryKey, currentAccount } from '@/lib/account';
import { neonWatchSync } from '@/lib/neonWatchSync';
import { parseSyncEntry, syncBatchSize, syncBodyLimit, type SyncEntry } from '@/lib/syncProtocol';

export const runtime = 'nodejs';

function reply(data: unknown, status = 200) {
  const headers = { 'Cache-Control': 'no-store', ...(status === 429 ? { 'Retry-After': '60' } : {}) };
  return Response.json(data, { status, headers });
}

async function sync(id: string, action: 'read' | 'write', entries: SyncEntry[] = []) {
  const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!databaseUrl) return reply({ error: 'not_configured' }, 503);
  try {
    const result = await neonWatchSync(databaseUrl, accountHistoryKey(id), action, entries);
    return result ? reply(result) : reply({ error: 'rate_limit' }, 429);
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}

export async function GET(request: Request) {
  const id = await currentAccount();
  if (!id || request.headers.get('x-streamx-account') !== id) return reply({ error: 'session' }, 401);
  return sync(id, 'read');
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.body) throw new SyntaxError();
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let raw = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > syncBodyLimit) {
      await reader.cancel();
      throw new RangeError();
    }
    raw += decoder.decode(value, { stream: true });
  }
  const json: unknown = JSON.parse(raw + decoder.decode());
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new SyntaxError();
  return json as Record<string, unknown>;
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  if ((origin && origin !== new URL(request.url).origin) || (fetchSite && fetchSite !== 'same-origin')) {
    return reply({ error: 'origin' }, 403);
  }
  const id = await currentAccount();
  if (!id) return reply({ error: 'session' }, 401);
  let body: Record<string, unknown>;
  try {
    body = await readBody(request);
  } catch (error) {
    return reply({ error: 'invalid_body' }, error instanceof RangeError ? 413 : 400);
  }
  if (body.account !== id) return reply({ error: 'session' }, 401);
  if (!Array.isArray(body.entries) || !body.entries.length || body.entries.length > syncBatchSize) {
    return reply({ error: 'invalid_entries' }, 400);
  }
  const entries = body.entries.map(entry => parseSyncEntry(entry));
  if (entries.some(entry => !entry)) return reply({ error: 'invalid_entry' }, 400);
  return sync(id, 'write', entries as SyncEntry[]);
}
