import { NextResponse } from 'next/server';
import { createPair, redeemPair } from '@/lib/pair';
import { accountCookie, currentAccount, issueSession, persistentCookieOptions, sessionCookie } from '@/lib/account';
import { isAccountBlocked, recordAccountLogin } from '@/lib/accountRegistry';

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).protocol + '//' + request.headers.get('host') ||
      request.headers.get('content-type') !== 'application/json') return new Response(null, {status: 403});
  const body = await request.json().catch(() => null);
  if (!body || await currentAccount()) return new Response(null, {status: 400});
  const headers = { 'Cache-Control': 'no-store' };
  try {
    if (body.action === 'create') {
      const pair = await createPair();
      return NextResponse.json(pair, {headers, status: pair ? 200 : 429});
    }
    if (typeof body.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token)) return new Response(null, {status: 400});
    const id = await redeemPair(body.token);
    if (!id) return NextResponse.json({ ready: false }, {headers});
    if (await isAccountBlocked(id).catch(() => false)) {
      return NextResponse.json({ ready: false }, { headers, status: 403 });
    }
    const session = issueSession(id);
    if (!session) throw new Error('Session unavailable');
    await recordAccountLogin(id).catch(() => undefined);
    const response = NextResponse.json({ ready: true }, {headers});
    const options = persistentCookieOptions();
    response.cookies.set(sessionCookie, session, {...options, httpOnly: true});
    response.cookies.set(accountCookie, id, options);
    return response;
  } catch {
    return new Response(null, {status: 503});
  }
}
