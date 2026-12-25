'use client';

import Link from 'next/link';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState, useTransition } from 'react';
import type { ManagedAccount } from '@/lib/accountRegistry';
import {
  adminLogout,
  createUserAction,
  deleteUserAction,
  refreshAccountsAction,
  removePinAction,
  resetPinAction,
  toggleBlockAction,
  updateNoteAction,
  type AdminMutationResult,
} from './actions';

type FilterKind = 'all' | 'pin' | 'no-pin' | 'blocked';
type ActiveEdit =
  | { id: string; mode: 'pin' }
  | { id: string; mode: 'note' }
  | { id: string; mode: 'delete' }
  | null;

const dateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

function formatTimestamp(ts: number | null | undefined): string {
  if (!ts || ts <= 0) return 'Chưa có';
  return dateFormatter.format(new Date(ts));
}

const inputClass =
  'min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]';

const primaryBtnClass =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-solid)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--accent-solid-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-50';

const ghostBtnClass =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-control-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-50';

const smallBtnClass =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-control)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-control-hover)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-50';

export default function AdminDashboard({
  initialAccounts,
  usingMemoryFallback,
}: {
  initialAccounts: ManagedAccount[];
  usingMemoryFallback: boolean;
}) {
  const [accounts, setAccounts] = useState<ManagedAccount[]>(initialAccounts);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKind>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [showCreatePin, setShowCreatePin] = useState(false);
  const [activeEdit, setActiveEdit] = useState<ActiveEdit>(null);
  const [editPinValue, setEditPinValue] = useState('');
  const [showEditPin, setShowEditPin] = useState(false);
  const [editNoteValue, setEditNoteValue] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const stats = useMemo(() => {
    const total = accounts.length;
    const withPin = accounts.filter((a) => a.hasPin).length;
    const blocked = accounts.filter((a) => a.blocked).length;
    return { total, withPin, withoutPin: total - withPin, blocked };
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((item) => {
      if (filter === 'pin' && !item.hasPin) return false;
      if (filter === 'no-pin' && item.hasPin) return false;
      if (filter === 'blocked' && !item.blocked) return false;
      if (!q) return true;
      return item.id.includes(q) || item.note.toLowerCase().includes(q);
    });
  }, [accounts, query, filter]);

  function applyResult(res: AdminMutationResult, closeEditOnSuccess = false) {
    setNotice({ ok: res.ok, text: res.message });
    if (res.accounts) setAccounts(res.accounts);
    if (res.ok && closeEditOnSuccess) {
      setActiveEdit(null);
      setEditPinValue('');
      setEditNoteValue('');
    }
  }

  function runAction(task: () => Promise<AdminMutationResult>, closeEditOnSuccess = false) {
    startTransition(async () => {
      const res = await task();
      applyResult(res, closeEditOnSuccess);
    });
  }

  function handleCreate(formData: FormData) {
    startTransition(async () => {
      const res = await createUserAction(formData);
      applyResult(res);
      if (res.ok) {
        setShowCreate(false);
        setShowCreatePin(false);
      }
    });
  }

  const filterOptions: Array<{ key: FilterKind; label: string; count: number }> = [
    { key: 'all', label: 'Tất cả', count: stats.total },
    { key: 'pin', label: 'Đang bật PIN', count: stats.withPin },
    { key: 'no-pin', label: 'Chưa bật PIN', count: stats.withoutPin },
    { key: 'blocked', label: 'Đã khóa', count: stats.blocked },
  ];

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-5 px-[var(--safe-page-gutter)] py-5 sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="h-6 w-6 text-[#e50914]" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight">Quản trị người dùng</h1>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Quản lý ID login (4 số), mã PIN bảo mật, ghi chú và trạng thái tài khoản.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={() => runAction(refreshAccountsAction)}
            className={ghostBtnClass}
          >
            <RefreshCw className={`h-4 w-4 ${isPending ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
          <Link href="/" className={ghostBtnClass}>Trang chủ</Link>
          <form action={adminLogout}>
            <button type="submit" className={ghostBtnClass}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </form>
        </div>
      </header>

      {usingMemoryFallback && (
        <p role="status" className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
          Chế độ localhost chưa cấu hình <code className="text-[var(--text-primary)]">DATABASE_URL</code> — dữ liệu đang lưu tạm trong bộ nhớ dev. Trên Vercel production sẽ tự dùng Neon DB thật.
        </p>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Thống kê tài khoản">
        {[
          { label: 'Tổng ID', value: stats.total, accent: false },
          { label: 'Đang bật PIN', value: stats.withPin, accent: true },
          { label: 'Chưa bật PIN', value: stats.withoutPin, accent: false },
          { label: 'Đã khóa', value: stats.blocked, accent: stats.blocked > 0 },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">{card.label}</p>
            <p className={`mt-1 text-2xl font-bold tabular-nums ${card.accent ? 'text-[#e50914]' : 'text-[var(--text-primary)]'}`}>
              {card.value}
            </p>
          </div>
        ))}
      </section>

      {notice && (
        <div
          role={notice.ok ? 'status' : 'alert'}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            notice.ok
              ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              : 'border-[#e50914]/60 bg-[#e50914]/15 text-[var(--text-primary)]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Đóng thông báo"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm theo ID hoặc ghi chú…"
              aria-label="Tìm theo ID hoặc ghi chú"
              className={`${inputClass} pl-9`}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setShowCreate((v) => !v);
              setShowCreatePin(false);
            }}
            className={primaryBtnClass}
          >
            {showCreate ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            <span>{showCreate ? 'Đóng form' : 'Thêm ID mới'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc tài khoản">
          {filterOptions.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={filter === option.key}
              onClick={() => setFilter(option.key)}
              className={
                filter === option.key
                  ? 'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#e50914] bg-[#e50914]/15 px-3 text-xs font-semibold text-[#e50914]'
                  : 'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-transparent px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-control)]'
              }
            >
              <span>{option.label}</span>
              <span className="tabular-nums opacity-80">{option.count}</span>
            </button>
          ))}
        </div>

        {showCreate && (
          <form
            action={handleCreate}
            className="grid gap-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-[130px_180px_minmax(0,1fr)_auto] sm:items-end"
          >
            <div className="space-y-1">
              <label htmlFor="create-id" className="block text-xs font-semibold text-[var(--text-secondary)]">
                ID login (4 số)
              </label>
              <input
                id="create-id"
                name="id"
                inputMode="numeric"
                required
                minLength={4}
                maxLength={4}
                pattern="[0-9]{4}"
                placeholder="1910"
                className={`${inputClass} tracking-widest`}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="create-pin" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Mã PIN (tùy chọn)
              </label>
              <div className="relative">
                <input
                  id="create-pin"
                  name="pin"
                  type={showCreatePin ? 'text' : 'password'}
                  inputMode="numeric"
                  minLength={4}
                  maxLength={6}
                  pattern="[0-9]{4,6}"
                  placeholder="4–6 số"
                  className={`${inputClass} pr-10 tracking-widest`}
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePin((v) => !v)}
                  aria-label={showCreatePin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showCreatePin ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="create-note" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Ghi chú (tên / thiết bị)
              </label>
              <input
                id="create-note"
                name="note"
                maxLength={80}
                placeholder="Ví dụ: TV phòng khách, Anh Tín"
                className={inputClass}
              />
            </div>

            <button type="submit" disabled={isPending} className={primaryBtnClass}>
              Tạo tài khoản
            </button>
          </form>
        )}
      </section>

      <section className="space-y-3" aria-label="Danh sách người dùng">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
            {accounts.length === 0
              ? 'Chưa có tài khoản nào được ghi nhận. Khi người dùng đăng nhập hoặc bạn bấm “Thêm ID mới”, tài khoản sẽ hiện tại đây.'
              : 'Không tìm thấy tài khoản khớp với từ khóa hoặc bộ lọc hiện tại.'}
          </div>
        ) : (
          <div className="grid gap-3">
            {filtered.map((item) => {
              const editingPin = activeEdit?.id === item.id && activeEdit.mode === 'pin';
              const editingNote = activeEdit?.id === item.id && activeEdit.mode === 'note';
              const confirmingDelete = activeEdit?.id === item.id && activeEdit.mode === 'delete';

              return (
                <article
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-xl font-bold tracking-wider tabular-nums text-[var(--text-primary)]">
                          {item.id}
                        </strong>
                        <span
                          className={
                            item.hasPin
                              ? 'inline-flex items-center gap-1 rounded-full border border-[#e50914]/60 bg-[#e50914]/15 px-2.5 py-0.5 text-xs font-semibold text-[#e50914]'
                              : 'inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-muted)]'
                          }
                        >
                          {item.hasPin ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
                          {item.hasPin ? 'Đang bật PIN' : 'Chưa bật PIN'}
                        </span>
                        {item.blocked && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#e50914] bg-[#e50914] px-2.5 py-0.5 text-xs font-semibold text-white">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Đã khóa
                          </span>
                        )}
                      </div>

                      {item.note && (
                        <p className="truncate text-sm text-[var(--text-secondary)]">{item.note}</p>
                      )}

                      <p className="text-xs text-[var(--text-muted)]">
                        Đăng nhập gần nhất: <span className="tabular-nums text-[var(--text-secondary)]">{formatTimestamp(item.lastLoginAt)}</span>
                        {item.hasPin && item.pinUpdatedAt ? (
                          <> · Cập nhật PIN: <span className="tabular-nums text-[var(--text-secondary)]">{formatTimestamp(item.pinUpdatedAt)}</span></>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setActiveEdit(editingPin ? null : { id: item.id, mode: 'pin' });
                          setEditPinValue('');
                          setShowEditPin(false);
                        }}
                        className={smallBtnClass}
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{item.hasPin ? 'Đổi PIN' : 'Đặt PIN'}</span>
                      </button>

                      {item.hasPin && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => runAction(() => removePinAction(item.id), true)}
                          className={smallBtnClass}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Gỡ PIN</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setActiveEdit(editingNote ? null : { id: item.id, mode: 'note' });
                          setEditNoteValue(item.note);
                        }}
                        className={smallBtnClass}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ghi chú</span>
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => runAction(() => toggleBlockAction(item.id, !item.blocked))}
                        className={smallBtnClass}
                      >
                        {item.blocked ? <Unlock className="h-3.5 w-3.5" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>{item.blocked ? 'Mở khóa' : 'Khóa'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setActiveEdit(confirmingDelete ? null : { id: item.id, mode: 'delete' })}
                        className={smallBtnClass}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#e50914]" aria-hidden="true" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  </div>

                  {editingPin && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        runAction(() => resetPinAction(item.id, editPinValue), true);
                      }}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3"
                    >
                      <div className="relative min-w-[170px] flex-1 sm:max-w-[220px]">
                        <input
                          type={showEditPin ? 'text' : 'password'}
                          inputMode="numeric"
                          required
                          minLength={4}
                          maxLength={6}
                          pattern="[0-9]{4,6}"
                          value={editPinValue}
                          onChange={(event) => setEditPinValue(event.target.value)}
                          placeholder="PIN mới (4–6 số)"
                          aria-label={`Mã PIN mới cho ID ${item.id}`}
                          className={`${inputClass} pr-10 tracking-widest`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditPin((v) => !v)}
                          aria-label={showEditPin ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
                          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          {showEditPin ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                        </button>
                      </div>
                      <button type="submit" disabled={isPending} className={primaryBtnClass}>
                        Lưu PIN mới
                      </button>
                      <button type="button" onClick={() => setActiveEdit(null)} className={ghostBtnClass}>
                        Hủy
                      </button>
                    </form>
                  )}

                  {editingNote && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        runAction(() => updateNoteAction(item.id, editNoteValue), true);
                      }}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3"
                    >
                      <input
                        type="text"
                        maxLength={80}
                        value={editNoteValue}
                        onChange={(event) => setEditNoteValue(event.target.value)}
                        placeholder="Nhập ghi chú tên / thiết bị"
                        aria-label={`Ghi chú cho ID ${item.id}`}
                        className={`${inputClass} min-w-[200px] flex-1`}
                      />
                      <button type="submit" disabled={isPending} className={primaryBtnClass}>
                        Lưu ghi chú
                      </button>
                      <button type="button" onClick={() => setActiveEdit(null)} className={ghostBtnClass}>
                        Hủy
                      </button>
                    </form>
                  )}

                  {confirmingDelete && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e50914]/60 bg-[#e50914]/15 p-3">
                      <p className="text-sm text-[var(--text-primary)]">
                        Xóa tài khoản <strong>{item.id}</strong> khỏi danh sách và gỡ mã PIN?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => runAction(() => deleteUserAction(item.id), true)}
                          className={primaryBtnClass}
                        >
                          Xác nhận xóa
                        </button>
                        <button type="button" onClick={() => setActiveEdit(null)} className={ghostBtnClass}>
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-muted)]">
        <strong className="text-[var(--text-secondary)]">Bảo mật mã PIN:</strong> Mã PIN được băm 1 chiều bằng <code className="text-[var(--text-primary)]">scrypt</code> nên không thể xem lại số PIN gốc. Khi người dùng quên PIN, bạn có thể bấm <strong>Đổi PIN</strong> để đặt lại PIN mới hoặc <strong>Gỡ PIN</strong> bất kỳ lúc nào.
      </footer>
    </div>
  );
}
