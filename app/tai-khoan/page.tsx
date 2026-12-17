
import { currentAccount } from '@/lib/account';
import { login, logout } from './actions';

const buttonStyle = 'min-h-12 w-full rounded-xl bg-[var(--accent-solid)] px-4 font-semibold text-white transition-colors hover:bg-[var(--accent-solid-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:w-auto';

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  const [id, query] = await Promise.all([currentAccount(), searchParams]);
  return (
    <main className="mx-auto w-full min-w-0 max-w-md space-y-4 px-[var(--safe-page-gutter)] py-5 sm:p-8">
      <h1 className="text-2xl font-bold">{id ? 'Tài khoản' : 'Đăng nhập'}</h1>
      {id ? (
        <form action={logout} className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
          <p className="flex flex-wrap items-baseline justify-between gap-2 lg:block">ID login <strong className="tabular-nums">{id}</strong></p>
          <p className="text-sm text-[var(--text-secondary)] lg:hidden">Phiên đăng nhập được ghi nhớ trên trình duyệt này.</p>
          <button className={buttonStyle}>Đăng xuất</button>
        </form>
      ) : (
        <form action={login} className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
          <label htmlFor="login-id" className="block font-semibold">ID login</label>
          <input id="login-id" name="id" type="password" inputMode="numeric" autoComplete="current-password"
            required minLength={4} maxLength={4} pattern="[0-9]{4}"
            className="block min-h-12 w-full min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-base tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:bg-[var(--bg-surface)]" />
          {query.loi && <p role="alert" className="text-sm text-[var(--accent-soft-text)]">{query.loi === 'doi' ? 'Tạm thời chưa thể đăng nhập. Hãy thử lại sau một phút.' : 'ID login không hợp lệ.'}</p>}
          <button className={buttonStyle}>Đăng nhập</button>
          <p className="text-sm text-[var(--text-muted)] lg:hidden">Bạn chỉ cần nhập ID một lần trên trình duyệt này.</p>
        </form>
      )}
    </main>
  );
}
