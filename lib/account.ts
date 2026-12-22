import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const sessionCookie = 'streamx-session';
export const accountCookie = 'streamx-account';
export const sessionAge = 365 * 24 * 60 * 60;
export const idPattern = /^\d{4}$/;

function secret() {
  return process.env.STREAMX_SESSION_SECRET ?? '';
}

function validId(id: string) {
  return idPattern.test(id) && (process.env.STREAMX_LOGIN_IDS ?? '').split(',').includes(id);
}

function signature(value: string) {
  return createHmac('sha256', secret()).update(value).digest('base64url');
}

export function issueSession(id: string) {
  if (secret().length < 32 || !validId(id)) return null;
  const payload = id + '.' + (Math.floor(Date.now() / 1000) + sessionAge);
  return payload + '.' + signature('session:' + payload);
}

export function verifySession(value?: string) {
  if (!value || value.length > 100 || secret().length < 32) return null;
  const [id, expiry, sig, extra] = value.split('.');
  if (extra !== undefined || !sig || !/^[A-Za-z0-9_-]{43}$/.test(sig) || !validId(id) || !/^\d{10}$/.test(expiry ?? '') ||
    Number(expiry) <= Math.floor(Date.now() / 1000)) return null;
  const expected = signature('session:' + id + '.' + expiry);
  return sig.length === expected.length && timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8')) ? id : null;
}

export async function currentSessionToken() {
  const token = (await cookies()).get(sessionCookie)?.value;
  return token && verifySession(token) ? token : null;
}

export async function currentAccount() {
  return verifySession((await cookies()).get(sessionCookie)?.value);
}

export function persistentCookieOptions() {
  return {
    path: '/',
    maxAge: sessionAge,
    // Include explicit Expires alongside Max-Age so older Android TV WebViews persist cookies to disk
    expires: new Date(Date.now() + sessionAge * 1000),
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' || !!process.env.VERCEL,
  };
}

export function accountHistoryKey(id: string) {
  return signature('history:' + id);
}
