import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const adminSessionCookie = 'streamx-admin-session';
const adminSessionAge = 12 * 60 * 60; // 12 hours

function sessionSecret() {
  return process.env.STREAMX_SESSION_SECRET ?? '';
}

function adminPassword() {
  return process.env.STREAMX_ADMIN_PASSWORD ?? '';
}

function digest(value: string) {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function isAdminConfigured() {
  return adminPassword().length >= 8 && sessionSecret().length >= 32;
}

export function verifyAdminPassword(input: string): boolean {
  const expected = adminPassword();
  if (!isAdminConfigured() || !input) return false;
  return timingSafeEqual(digest(input), digest(expected));
}

function signAdminSession(expiry: string) {
  const passwordFingerprint = digest(adminPassword()).toString('hex');
  return createHmac('sha256', sessionSecret())
    .update(`admin-session:${expiry}:${passwordFingerprint}`)
    .digest('base64url');
}

export function issueAdminSession(): string | null {
  if (!isAdminConfigured()) return null;
  const expiry = String(Math.floor(Date.now() / 1000) + adminSessionAge);
  return `admin.${expiry}.${signAdminSession(expiry)}`;
}

export function verifyAdminSession(token?: string): boolean {
  if (!token || !isAdminConfigured() || token.length > 100) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'admin') return false;
  const [, expiry, sig] = parts;
  if (!/^\d{10}$/.test(expiry) || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return false;
  if (Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  const expected = signAdminSession(expiry);
  return sig.length === expected.length && timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'));
}

export async function isAdminAuthenticated(): Promise<boolean> {
  return verifyAdminSession((await cookies()).get(adminSessionCookie)?.value);
}

export function adminCookieOptions() {
  return {
    path: '/',
    httpOnly: true,
    maxAge: adminSessionAge,
    expires: new Date(Date.now() + adminSessionAge * 1000),
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production' || !!process.env.VERCEL,
  };
}
