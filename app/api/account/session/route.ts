import { cookies } from 'next/headers';
import {
  accountCookie,
  currentSessionToken,
  issueSession,
  persistentCookieOptions,
  sessionCookie,
  verifySession,
} from '@/lib/account';

export const runtime = 'nodejs';

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET() {
  const token = await currentSessionToken();
  if (!token) return reply({ authenticated: false });
  const account = verifySession(token);
  if (!account) return reply({ authenticated: false });

  // Refresh persistent cookies (with explicit Expires) whenever the app checks session on startup
  const jar = await cookies();
  const options = persistentCookieOptions();
  jar.set(sessionCookie, token, { ...options, httpOnly: true });
  jar.set(accountCookie, account, options);

  return reply({ authenticated: true, account, token });
}

export async function POST(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ restored: false, error: 'origin' }, 403);
  }
  let body: { token?: unknown } | null = null;
  try {
    body = (await request.json()) as { token?: unknown };
  } catch {
    return reply({ restored: false, error: 'invalid_body' }, 400);
  }

  const rawToken = typeof body?.token === 'string' ? body.token.trim() : '';
  const account = verifySession(rawToken);
  if (!account) {
    return reply({ restored: false, error: 'invalid_token' }, 401);
  }

  // Re-issue a fresh 365-day signed session and persist cookies to WebView/browser
  const renewedToken = issueSession(account) ?? rawToken;
  const jar = await cookies();
  const options = persistentCookieOptions();
  jar.set(sessionCookie, renewedToken, { ...options, httpOnly: true });
  jar.set(accountCookie, account, options);

  return reply({ restored: true, account, token: renewedToken });
}
