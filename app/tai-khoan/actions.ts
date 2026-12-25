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
import {
  deleteAccountPin,
  hasAccountPin,
  pinPattern,
  setInitialAccountPin,
  updateAccountPin,
  verifyAccountPin,
} from '@/lib/accountPin';
import { isAccountBlocked, recordAccountLogin } from '@/lib/accountRegistry';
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

const pinAttempts = new Map<string, { bucket: number; count: number }>();

function allowPinAttemptInMemory(accountId: string) {
  const minute = Math.floor(Date.now() / 60_000);
  const current = pinAttempts.get(accountId);
  if (!current || current.bucket !== minute) {
    pinAttempts.set(accountId, { bucket: minute, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= 10;
}

async function allowRateLimit(key: string, maxPerMinute: number, fallback: () => boolean) {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    try {
      return !!await neonWatchSync(url, key, 'read', [], maxPerMinute);
    } catch {
      return false;
    }
  }
  return process.env.NODE_ENV !== 'production' && fallback();
}

function loginErrorUrl(error: string, id?: string, pair?: string) {
  const params = new URLSearchParams({ loi: error });
  if (id && idPattern.test(id)) params.set('id', id);
  if (pair && /^[A-Z2-9]{6}$/.test(pair)) params.set('pair', pair);
  return '/tai-khoan?' + params.toString();
}

export async function login(form: FormData) {
  if (await currentAccount()) redirect('/');
  const id = String(form.get('id') ?? '').trim();
  const pin = String(form.get('pin') ?? '').trim();
  const pairCode = String(form.get('pair') ?? '').trim().toUpperCase();

  if (!idPattern.test(id)) redirect(loginErrorUrl('id', undefined, pairCode));
  if (!await allowRateLimit('streamx-login-limit', 8, allowLoginInMemory)) {
    redirect(loginErrorUrl('doi', id, pairCode));
  }

  const blocked = await isAccountBlocked(id).catch(() => false);
  if (blocked) {
    redirect(loginErrorUrl('khoa', id, pairCode));
  }

  let hasPin = false;
  try {
    hasPin = await hasAccountPin(id);
  } catch {
    redirect(loginErrorUrl('doi', id, pairCode));
  }

  if (hasPin) {
    if (!pin) redirect(loginErrorUrl('pin-thieu', id, pairCode));
    if (!pinPattern.test(pin)) redirect(loginErrorUrl('pin-dinh-dang', id, pairCode));
    if (!await allowRateLimit('streamx-pin-check:' + id, 10, () => allowPinAttemptInMemory(id))) {
      redirect(loginErrorUrl('doi', id, pairCode));
    }
    const check = await verifyAccountPin(id, pin).catch(() => 'invalid' as const);
    if (check !== 'ok') redirect(loginErrorUrl('pin-sai', id, pairCode));
  } else if (pin) {
    if (!pinPattern.test(pin)) redirect(loginErrorUrl('pin-dinh-dang', id, pairCode));
    const created = await setInitialAccountPin(id, pin).catch(() => false);
    if (!created) {
      // Another device may have set a PIN concurrently; verify against the newly saved PIN.
      const check = await verifyAccountPin(id, pin).catch(() => 'invalid' as const);
      if (check !== 'ok') redirect(loginErrorUrl('pin-sai', id, pairCode));
    }
  }

  const session = issueSession(id);
  if (!session) redirect(loginErrorUrl('id', undefined, pairCode));

  await recordAccountLogin(id).catch(() => undefined);

  const jar = await cookies();
  const options = persistentCookieOptions();
  jar.set(sessionCookie, session, { ...options, httpOnly: true });
  jar.set(accountCookie, id, options);
  if (/^[A-Z2-9]{6}$/.test(pairCode)) redirect('/tai-khoan?pair=' + pairCode);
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
  if (await isAccountBlocked(account).catch(() => false)) redirect('/tai-khoan?result=error');
  const code = String(form.get('code') ?? '').trim().toUpperCase();
  const ok = await approvePair(code, account).catch(() => false);
  redirect('/tai-khoan?result=' + (ok ? 'ok' : 'error'));
}

export type PinActionState = {
  hasPin: boolean;
  ok: boolean | null;
  message: string;
  revision: number;
};

export async function managePin(prev: PinActionState, form: FormData): Promise<PinActionState> {
  const revision = prev.revision + 1;
  const account = await currentAccount();
  if (!account) {
    return { ...prev, ok: false, message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', revision };
  }

  const intent = String(form.get('intent') ?? 'save');
  const currentPin = String(form.get('currentPin') ?? '').trim();
  const newPin = String(form.get('newPin') ?? '').trim();
  const confirmPin = String(form.get('confirmPin') ?? '').trim();

  if (!await allowRateLimit('streamx-pin-manage:' + account, 10, () => allowPinAttemptInMemory('m:' + account))) {
    return { ...prev, ok: false, message: 'Bạn thử quá nhiều lần. Vui lòng đợi một phút rồi thử lại.', revision };
  }

  let currentlyProtected = false;
  try {
    currentlyProtected = await hasAccountPin(account);
  } catch {
    return { ...prev, ok: false, message: 'Tạm thời chưa kết nối được kho lưu trữ mã PIN.', revision };
  }

  if (intent === 'remove') {
    if (!currentlyProtected) {
      return { hasPin: false, ok: true, message: 'Tài khoản này chưa bật mã PIN.', revision };
    }
    const check = await verifyAccountPin(account, currentPin).catch(() => 'invalid' as const);
    if (check !== 'ok') {
      return { hasPin: true, ok: false, message: 'Mã PIN hiện tại không đúng.', revision };
    }
    try {
      await deleteAccountPin(account);
      return { hasPin: false, ok: true, message: 'Đã gỡ mã PIN bảo mật.', revision };
    } catch {
      return { hasPin: true, ok: false, message: 'Chưa gỡ được mã PIN. Vui lòng thử lại.', revision };
    }
  }

  if (!pinPattern.test(newPin)) {
    return { hasPin: currentlyProtected, ok: false, message: 'Mã PIN mới phải gồm 4–6 chữ số.', revision };
  }
  if (newPin !== confirmPin) {
    return { hasPin: currentlyProtected, ok: false, message: 'Hai mã PIN nhập lại chưa khớp.', revision };
  }

  if (currentlyProtected) {
    const check = await verifyAccountPin(account, currentPin).catch(() => 'invalid' as const);
    if (check !== 'ok') {
      return { hasPin: true, ok: false, message: 'Mã PIN hiện tại không đúng.', revision };
    }
    try {
      await updateAccountPin(account, newPin);
      return { hasPin: true, ok: true, message: 'Đã cập nhật mã PIN mới.', revision };
    } catch {
      return { hasPin: true, ok: false, message: 'Chưa lưu được mã PIN mới. Vui lòng thử lại.', revision };
    }
  }

  try {
    const created = await setInitialAccountPin(account, newPin);
    if (!created) {
      return { hasPin: true, ok: false, message: 'Mã PIN vừa được thiết lập ở thiết bị khác. Hãy tải lại trang rồi thử đổi PIN.', revision };
    }
    return { hasPin: true, ok: true, message: 'Đã đặt mã PIN bảo mật thành công.', revision };
  } catch {
    return { hasPin: false, ok: false, message: 'Chưa lưu được mã PIN. Vui lòng thử lại.', revision };
  }
}
