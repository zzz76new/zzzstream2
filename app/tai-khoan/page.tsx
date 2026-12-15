
import { currentAccount } from '@/lib/account';
import { login, logout } from './actions';

const buttonStyle = 'min-h-11 rounded-xl bg-[var(--accent-solid)] px-4 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]';

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ loi?: string }> }) {
  const [id, query] = await Promise.all([currentAccount(), searchParams]);
  return (
    <main className="mx-auto max-w-md space-y-4 p-4 sm:p-8">
      <h1 className="text-2xl font-bold">{id ? 'Tài khoản' : 'Đăng nhập'}</h1>
      {id ? (
        <form action={logout} className="space-y-4">
          <p>ID login <strong>{id}</strong></p>
          <button className={buttonStyle}>Đăng xuất</button>
        </form>
      ) : (
        <form action={login} className="space-y-3">
          <label htmlFor="login-id" className="block font-semibold">ID login</label>
          <input id="login-id" name="id" type="password" inputMode="numeric" autoComplete="current-password"
            required minLength={4} maxLength={4} pattern="[0-9]{4}"
            className="block min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-base focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]" />
          {query.loi && <p role="alert">{query.loi === 'doi' ? 'Tạm thời chưa thể đăng nhập. Hãy thử lại sau một phút.' : 'ID login không hợp lệ.'}</p>}
          <button className={buttonStyle}>Đăng nhập</button>
        </form>
      )}
    </main>
  );
}
