'use client';

import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useActionState, useState } from 'react';
import { adminLogin, type AdminLoginState } from './actions';

export default function AdminLoginForm() {
  const [state, formAction, pending] = useActionState<AdminLoginState, FormData>(adminLogin, { error: '' });
  const [show, setShow] = useState(false);

  return (
    <form
      action={formAction}
      className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6"
    >
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="h-6 w-6 text-[#e50914]" aria-hidden="true" />
        <div>
          <h1 className="text-xl font-bold tracking-tight">Quản trị ZzzStream</h1>
          <p className="text-xs text-[var(--text-muted)]">Khu vực quản lý ID login và mã PIN</p>
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="admin-password" className="block text-sm font-semibold">
          Mật khẩu quản trị
        </label>
        <div className="relative">
          <input
            id="admin-password"
            name="password"
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            required
            placeholder="Nhập mật khẩu admin"
            className="block min-h-12 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 pr-12 text-base focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:bg-[var(--bg-surface)]"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            aria-pressed={show}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
          >
            {show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {state.error && (
        <p role="alert" className="text-sm text-[var(--accent-soft-text)]">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-xl bg-[var(--accent-solid)] px-4 font-semibold text-white transition-colors hover:bg-[var(--accent-solid-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-60 lg:min-h-11"
      >
        {pending ? 'Đang kiểm tra…' : 'Đăng nhập quản trị'}
      </button>
    </form>
  );
}
