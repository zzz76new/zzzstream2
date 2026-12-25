import AccountLoginForm from './AccountLoginForm';
import { currentAccount } from '@/lib/account';
import { login, logout, approve } from './actions';
import { LogoutButton, SyncStatusBadge } from './AccountControls';

const buttonStyle = 'min-h-12 w-full rounded-xl bg-[var(--accent-solid)] px-4 font-semibold text-white transition-colors hover:bg-[var(--accent-solid-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:w-auto';

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ loi?: string; pair?: string; result?: string }> }) {
  const [id, query] = await Promise.all([currentAccount(), searchParams]);
  return (
    <main className="mx-auto w-full min-w-0 max-w-md space-y-4 px-[var(--safe-page-gutter)] py-5 sm:p-8">
      <h1 className="text-2xl font-bold">{id ? 'Tài khoản' : 'Đăng nhập'}</h1>
      {id ? (
        <>
        <form action={logout} className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6">
          <p className="flex flex-wrap items-baseline justify-between gap-2">
            <span>ID login</span>
            <strong className="text-lg tabular-nums text-[var(--text-primary)]">{id}</strong>
          </p>
          <p className="text-sm text-[var(--text-secondary)]">
            Phiên đăng nhập được ghi nhớ tự động trên thiết bị này kể cả khi đóng app.
          </p>
          <SyncStatusBadge />
          <LogoutButton className={buttonStyle} />
        </form>
        <form action={approve} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] p-5">
          <label htmlFor="code" className="font-semibold">Ghép nối TV</label>
          <p>Chỉ xác nhận nếu mã trùng với mã trên TV của bạn. TV sẽ đăng nhập vào tài khoản này.</p>
          <input id="code" name="code" required pattern="[a-zA-Z2-9]{6}" maxLength={6}
            defaultValue={typeof query.pair === 'string' ? query.pair.slice(0,6) : ''}
            className="w-full rounded-xl border bg-transparent p-3 uppercase" placeholder="Mã 6 ký tự" />
          <button className={buttonStyle}>Xác nhận ghép nối</button>
          {query.result && <p role="status">{query.result === 'ok' ? 'Đã xác nhận ghép nối.' : 'Không thể xác nhận. Hãy kiểm tra mã và thử lại.'}</p>}
        </form>
        </>
      ) : (
        <AccountLoginForm>
        <form action={login} className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6">
          {query.pair && <><p>Đăng nhập để xác nhận ghép nối TV.</p><input type="hidden" name="pair" value={query.pair} /></>}
          <label htmlFor="login-id" className="block font-semibold">ID login</label>
          <input
            id="login-id"
            name="id"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            required
            minLength={4}
            maxLength={4}
            pattern="[0-9]{4}"
            placeholder="Nhập 4 số ID"
            className="block min-h-12 w-full min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-base tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:bg-[var(--bg-surface)]"
          />
          {query.loi && (
            <p role="alert" className="text-sm text-[var(--accent-soft-text)]">
              {query.loi === 'doi' ? 'Tạm thời chưa thể đăng nhập. Hãy thử lại sau một phút.' : 'ID login không hợp lệ.'}
            </p>
          )}
          <button type="submit" className={buttonStyle}>Đăng nhập</button>
          <p className="text-sm text-[var(--text-muted)]">
            Bạn chỉ cần nhập ID một lần — app tự động ghi nhớ khi thoát và mở lại.
          </p>
        </form>
        </AccountLoginForm>
      )}
    </main>
  );
}
