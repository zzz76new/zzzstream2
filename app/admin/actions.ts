'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { idPattern } from '@/lib/account';
import { deleteAccountPin, pinPattern, updateAccountPin } from '@/lib/accountPin';
import {
  createManagedAccount,
  deleteManagedAccount,
  listManagedAccounts,
  setManagedAccountBlocked,
  updateManagedAccountNote,
  type ManagedAccount,
} from '@/lib/accountRegistry';
import {
  adminCookieOptions,
  adminSessionCookie,
  isAdminAuthenticated,
  isAdminConfigured,
  issueAdminSession,
  verifyAdminPassword,
} from '@/lib/adminAuth';
import { neonWatchSync } from '@/lib/neonWatchSync';

let loginBucket = -1;
let loginCount = 0;

function allowAdminLoginInMemory() {
  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== loginBucket) {
    loginBucket = minute;
    loginCount = 0;
  }
  return ++loginCount <= 6;
}

async function allowAdminLogin() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    try {
      return !!await neonWatchSync(url, 'streamx-admin-login-limit', 'read', [], 6);
    } catch {
      return false;
    }
  }
  return process.env.NODE_ENV !== 'production' && allowAdminLoginInMemory();
}

export type AdminLoginState = { error: string };

export async function adminLogin(_prev: AdminLoginState, form: FormData): Promise<AdminLoginState> {
  if (!isAdminConfigured()) {
    return { error: 'Chưa cấu hình STREAMX_ADMIN_PASSWORD trên máy chủ.' };
  }
  if (!await allowAdminLogin()) {
    return { error: 'Bạn thử quá nhiều lần. Vui lòng đợi một phút rồi thử lại.' };
  }
  const password = String(form.get('password') ?? '');
  if (!verifyAdminPassword(password)) {
    return { error: 'Mật khẩu quản trị không đúng.' };
  }
  const token = issueAdminSession();
  if (!token) {
    return { error: 'Không tạo được phiên quản trị. Kiểm tra lại STREAMX_SESSION_SECRET.' };
  }
  const jar = await cookies();
  jar.set(adminSessionCookie, token, adminCookieOptions());
  redirect('/admin');
}

export async function adminLogout() {
  const jar = await cookies();
  jar.delete(adminSessionCookie);
  redirect('/admin');
}

export type AdminMutationResult = {
  ok: boolean;
  message: string;
  accounts?: ManagedAccount[];
};

async function requireAdmin(): Promise<AdminMutationResult | null> {
  if (!await isAdminAuthenticated()) {
    return { ok: false, message: 'Phiên quản trị đã hết hạn. Vui lòng tải lại trang và đăng nhập lại.' };
  }
  return null;
}

async function finishMutation(message: string): Promise<AdminMutationResult> {
  revalidatePath('/admin');
  const accounts = await listManagedAccounts();
  return { ok: true, message, accounts };
}

export async function refreshAccountsAction(): Promise<AdminMutationResult> {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const accounts = await listManagedAccounts();
    return { ok: true, message: 'Đã làm mới danh sách tài khoản.', accounts };
  } catch {
    return { ok: false, message: 'Không tải được danh sách tài khoản từ cơ sở dữ liệu.' };
  }
}

export async function createUserAction(form: FormData): Promise<AdminMutationResult> {
  const denied = await requireAdmin();
  if (denied) return denied;

  const id = String(form.get('id') ?? '').trim();
  const pin = String(form.get('pin') ?? '').trim();
  const note = String(form.get('note') ?? '');

  if (!idPattern.test(id)) return { ok: false, message: 'ID login phải gồm đúng 4 chữ số (0000–9999).' };
  if (pin && !pinPattern.test(pin)) return { ok: false, message: 'Mã PIN phải gồm 4–6 chữ số (hoặc để trống).' };

  try {
    const created = await createManagedAccount(id, note, pin || undefined);
    if (!created.ok) {
      if (created.reason === 'exists') return { ok: false, message: `ID ${id} đã tồn tại trong danh sách.` };
      if (created.reason === 'invalid_pin') return { ok: false, message: 'Mã PIN phải gồm 4–6 chữ số.' };
      return { ok: false, message: 'ID login không hợp lệ.' };
    }
    return await finishMutation(
      pin ? `Đã tạo tài khoản ${id} kèm mã PIN bảo mật.` : `Đã tạo tài khoản ${id} (chưa bật PIN).`,
    );
  } catch {
    return { ok: false, message: 'Chưa tạo được tài khoản. Kiểm tra kết nối cơ sở dữ liệu.' };
  }
}

export async function resetPinAction(id: string, newPin: string): Promise<AdminMutationResult> {
  const denied = await requireAdmin();
  if (denied) return denied;
  const cleanId = id.trim();
  const cleanPin = newPin.trim();
  if (!idPattern.test(cleanId)) return { ok: false, message: 'ID login không hợp lệ.' };
  if (!pinPattern.test(cleanPin)) return { ok: false, message: 'Mã PIN mới phải gồm 4–6 chữ số.' };

  try {
    await updateAccountPin(cleanId, cleanPin);
    return await finishMutation(`Đã đặt lại mã PIN mới cho ID ${cleanId}.`);
  } catch {
    return { ok: false, message: 'Chưa đặt lại được mã PIN. Vui lòng thử lại.' };
  }
}

export async function removePinAction(id: string): Promise<AdminMutationResult> {
  const denied = await requireAdmin();
  if (denied) return denied;
  const cleanId = id.trim();
  if (!idPattern.test(cleanId)) return { ok: false, message: 'ID login không hợp lệ.' };

  try {
    await deleteAccountPin(cleanId);
    return await finishMutation(`Đã gỡ mã PIN của ID ${cleanId}.`);
  } catch {
    return { ok: false, message: 'Chưa gỡ được mã PIN. Vui lòng thử lại.' };
  }
}

export async function updateNoteAction(id: string, note: string): Promise<AdminMutationResult> {
  const denied = await requireAdmin();
  if (denied) return denied;
  const cleanId = id.trim();
  if (!idPattern.test(cleanId)) return { ok: false, message: 'ID login không hợp lệ.' };

  try {
    await updateManagedAccountNote(cleanId, note);
    return await finishMutation(`Đã cập nhật ghi chú cho ID ${cleanId}.`);
  } catch {
    return { ok: false, message: 'Chưa cập nhật được ghi chú. Vui lòng thử lại.' };
  }
}

export async function toggleBlockAction(id: string, blocked: boolean): Promise<AdminMutationResult> {
  const denied = await requireAdmin();
  if (denied) return denied;
  const cleanId = id.trim();
  if (!idPattern.test(cleanId)) return { ok: false, message: 'ID login không hợp lệ.' };

  try {
    await setManagedAccountBlocked(cleanId, blocked);
    return await finishMutation(blocked ? `Đã khóa ID ${cleanId}.` : `Đã mở khóa ID ${cleanId}.`);
  } catch {
    return { ok: false, message: 'Chưa cập nhật được trạng thái tài khoản.' };
  }
}

export async function deleteUserAction(id: string): Promise<AdminMutationResult> {
  const denied = await requireAdmin();
  if (denied) return denied;
  const cleanId = id.trim();
  if (!idPattern.test(cleanId)) return { ok: false, message: 'ID login không hợp lệ.' };

  try {
    await deleteManagedAccount(cleanId);
    return await finishMutation(`Đã xóa ID ${cleanId} và gỡ mã PIN tương ứng.`);
  } catch {
    return { ok: false, message: 'Chưa xóa được tài khoản. Vui lòng thử lại.' };
  }
}
