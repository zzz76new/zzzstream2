
'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { accountCookie, currentAccount, idPattern, issueSession, sessionAge, sessionCookie } from '@/lib/account';
import { neonWatchSync } from '@/lib/neonWatchSync';

let bucket = -1;
let attempts = 0;

async function allowLogin() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    try {
      return !!await neonWatchSync(url, 'streamx-login-limit', 'read', [], 8);
    } catch { return false; }
  }
  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== bucket) {
    bucket = minute;
    attempts = 0;
  }
  return ++attempts <= 8;
}

export async function login(form: FormData) {
  if (await currentAccount()) redirect('/');
  const id = String(form.get('id') ?? '').trim();
  if (!idPattern.test(id)) redirect('/tai-khoan?loi=id');
  if (!await allowLogin()) redirect('/tai-khoan?loi=doi');
  const session = issueSession(id);
  if (!session) redirect('/tai-khoan?loi=id');

  const jar = await cookies();
  const options = { path: '/', maxAge: sessionAge, sameSite: 'lax' as const, secure: !!process.env.VERCEL };
  jar.set(sessionCookie, session, { ...options, httpOnly: true });
  jar.set(accountCookie, id, options);
  redirect('/');
}

export async function logout() {
  const jar = await cookies();
  jar.delete(sessionCookie);
  jar.delete(accountCookie);
  redirect('/');
}
