'use client';

import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { useActionState, useState } from 'react';
import { managePin, type PinActionState } from './actions';

const inputClass =
  'block min-h-12 w-full min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 pr-12 text-base tracking-widest tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:bg-[var(--bg-surface)]';

const secondaryButtonClass =
  'min-h-12 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-control)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-control-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:w-auto';

function PinInput({
  id,
  name,
  label,
  placeholder,
  autoComplete,
  show,
  onToggleShow,
}: {
  id: string;
  name: string;
  label: string;
  placeholder: string;
  autoComplete: string;
  show: boolean;
  onToggleShow: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-[var(--text-secondary)]">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={show ? 'text' : 'password'}
          inputMode="numeric"
          autoComplete={autoComplete}
          required
          minLength={4}
          maxLength={6}
          pattern="[0-9]{4,6}"
          placeholder={placeholder}
          className={inputClass}
        />
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={show ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
          aria-pressed={show}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
        >
          {show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export default function PinSettingsCard({
  initialHasPin,
  buttonClassName,
}: {
  initialHasPin: boolean;
  buttonClassName: string;
}) {
  const [state, formAction, pending] = useActionState<PinActionState, FormData>(managePin, {
    hasPin: initialHasPin,
    ok: null,
    message: '',
    revision: 0,
  });
  const [mode, setMode] = useState<'idle' | 'change' | 'remove'>('idle');
  const [showPins, setShowPins] = useState(false);
  const [handledRev, setHandledRev] = useState(0);

  if (state.ok === true && state.revision !== handledRev) {
    setHandledRev(state.revision);
    setMode('idle');
    setShowPins(false);
  }

  const toggleShow = () => setShowPins((value) => !value);
  const activeMode = state.hasPin ? mode : 'change';
  const isFormOpen = !state.hasPin || activeMode !== 'idle';

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {state.hasPin ? (
            <ShieldCheck className="h-5 w-5 text-[#e50914]" aria-hidden="true" />
          ) : (
            <KeyRound className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          )}
          <h2 className="font-semibold">Mã PIN bảo mật</h2>
        </div>
        <span
          className={
            state.hasPin
              ? 'rounded-full border border-[#e50914]/60 bg-[#e50914]/15 px-2.5 py-0.5 text-xs font-semibold text-[#e50914]'
              : 'rounded-full border border-[var(--border-strong)] bg-transparent px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]'
          }
        >
          {state.hasPin ? 'Đang bảo vệ' : 'Chưa bật'}
        </span>
      </div>

      <p className="text-sm text-[var(--text-secondary)]">
        {state.hasPin
          ? 'Thiết bị mới khi đăng nhập bằng ID này sẽ cần nhập đúng mã PIN.'
          : 'Đặt mã PIN 4–6 số để bảo vệ ID login và lịch sử xem của bạn trên các thiết bị khác.'}
      </p>

      {state.hasPin && activeMode === 'idle' && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              setMode('change');
              setShowPins(false);
            }}
            className={buttonClassName}
          >
            Đổi mã PIN
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('remove');
              setShowPins(false);
            }}
            className={secondaryButtonClass}
          >
            Gỡ mã PIN
          </button>
        </div>
      )}

      {isFormOpen && (
        <form
          key={`${state.hasPin}-${activeMode}-${state.revision}`}
          action={formAction}
          className="space-y-3"
        >
          <input type="hidden" name="intent" value={activeMode === 'remove' ? 'remove' : 'save'} />

          {state.hasPin && (
            <PinInput
              id="pin-current"
              name="currentPin"
              label="Mã PIN hiện tại"
              placeholder="Nhập PIN đang dùng"
              autoComplete="current-password"
              show={showPins}
              onToggleShow={toggleShow}
            />
          )}

          {activeMode !== 'remove' && (
            <>
              <PinInput
                id="pin-new"
                name="newPin"
                label={state.hasPin ? 'Mã PIN mới (4–6 số)' : 'Đặt mã PIN (4–6 số)'}
                placeholder="Ví dụ: 1234"
                autoComplete="new-password"
                show={showPins}
                onToggleShow={toggleShow}
              />
              <PinInput
                id="pin-confirm"
                name="confirmPin"
                label="Nhập lại mã PIN"
                placeholder="Nhập lại để xác nhận"
                autoComplete="new-password"
                show={showPins}
                onToggleShow={toggleShow}
              />
            </>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="submit" disabled={pending} className={buttonClassName}>
              {pending
                ? 'Đang lưu…'
                : activeMode === 'remove'
                  ? 'Xác nhận gỡ PIN'
                  : state.hasPin
                    ? 'Lưu mã PIN mới'
                    : 'Đặt mã PIN'}
            </button>
            {state.hasPin && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setMode('idle');
                  setShowPins(false);
                }}
                className={secondaryButtonClass}
              >
                Hủy
              </button>
            )}
          </div>
        </form>
      )}

      {state.message && (
        <p
          role={state.ok === false ? 'alert' : 'status'}
          className={
            state.ok === false
              ? 'text-sm text-[var(--accent-soft-text)]'
              : 'text-sm text-[var(--text-primary)]'
          }
        >
          {state.message}
        </p>
      )}
    </section>
  );
}
