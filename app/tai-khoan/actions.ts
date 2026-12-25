'use server';

import { approvePair } from '@/lib/pair';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  accountCookie,
  currentAccount,
  idPattern,
  issueSession,
  persistentCookieOptions,
  sessionCookie,
} from '@/lib/account';
import { neonWatchSync } from '@/lib/neonWatchSync';

let bucket = -1;
let attempts = 0;

function allowLoginInMemory() {
  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== bucket) {
    bucket = minute;
    attempts = 0;
  }
  return ++attempts <= 8;
}

async function allowLogin() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    try {
      return !!await neonWatchSync(url, 'streamx-login-limit', 'read', [], 8);
    } catch {
      return false;
    }
  }
  return process.env.NODE_ENV !== 'production' && allowLoginInMemory();
}

export async function login(form: FormData) {
  if (await currentAccount()) redirect('/');
  const id = String(form.get('id') ?? '').trim();
  if (!idPattern.test(id)) redirect('/tai-khoan?loi=id');
  if (!await allowLogin()) redirect('/tai-khoan?loi=doi');
  const session = issueSession(id);
  if (!session) redirect('/tai-khoan?loi=id');

  const jar = await cookies();
  const options = persistentCookieOptions();
  jar.set(sessionCookie, session, { ...options, httpOnly: true });
  jar.set(accountCookie, id, options);
  const code = String(form.get('pair') ?? '');
  if (/^[A-Z2-9]{6}$/.test(code)) redirect('/tai-khoan?pair=' + code);
  redirect('/');
}

export async function logout() {
  const jar = await cookies();
  jar.delete(sessionCookie);
  jar.delete(accountCookie);
  redirect('/');
}

export async function approve(form: FormData) {
  const account = await currentAccount();
  if (!account) redirect('/tai-khoan');
  const code = String(form.get('code') ?? '').trim().toUpperCase();
  const ok = await approvePair(code, account).catch(() => false);
  redirect('/tai-khoan?result=' + (ok ? 'ok' : 'error'));
}
