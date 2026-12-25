'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

const inputClass =
  'block min-h-12 w-full min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-base tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:bg-[var(--bg-surface)]';

export default function LoginFields({
  defaultId = '',
  pinRequiredHint = false,
}: {
  defaultId?: string;
  pinRequiredHint?: boolean;
}) {
  const [showPin, setShowPin] = useState(false);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor="login-id" className="block font-semibold">ID login</label>
        <input
          id="login-id"
          name="id"
          type="password"
          inputMode="numeric"
          autoComplete="username"
          required
          minLength={4}
          maxLength={4}
          pattern="[0-9]{4}"
          defaultValue={defaultId}
          placeholder="Nhập 4 số ID"
          className={inputClass}
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="login-pin" className="block font-semibold">Mã PIN</label>
          <span className="text-xs text-[var(--text-muted)]">
            {pinRequiredHint ? 'Bắt buộc với ID này' : '4–6 số · tùy chọn lần đầu'}
          </span>
        </div>
        <div className="relative">
          <input
            id="login-pin"
            name="pin"
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            autoComplete="current-password"
            minLength={4}
            maxLength={6}
            pattern="[0-9]{4,6}"
            placeholder={pinRequiredHint ? 'Nhập mã PIN 4–6 số' : 'Nhập PIN hoặc để trống'}
            className={`${inputClass} pr-12 tracking-widest`}
          />
          <button
            type="button"
            onClick={() => setShowPin((value) => !value)}
            aria-label={showPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
            aria-pressed={showPin}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
          >
            {showPin ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
}
