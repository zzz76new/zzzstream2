import AccountLoginForm from './AccountLoginForm';
import LoginFields from './LoginFields';
import PinSettingsCard from './PinSettingsCard';
import QrPairForm from './QrPairForm';
import { currentAccount, idPattern } from '@/lib/account';
import { hasAccountPin } from '@/lib/accountPin';
import { login, logout, approve } from './actions';
import { LogoutButton, SyncStatusBadge } from './AccountControls';

const buttonStyle = 'min-h-12 w-full rounded-xl bg-[var(--accent-solid)] px-4 font-semibold text-white transition-colors hover:bg-[var(--accent-solid-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] lg:min-h-11 lg:w-auto';

function loginErrorMessage(loi?: string) {
  switch (loi) {
    case 'doi':
      return 'Tạm thời chưa thể đăng nhập. Hãy thử lại sau một phút.';
    case 'pin-thieu':
      return 'ID này đã bật mã PIN. Hãy nhập mã PIN 4–6 số để đăng nhập.';
    case 'pin-sai':
      return 'Mã PIN không đúng. Vui lòng thử lại.';
    case 'pin-dinh-dang':
      return 'Mã PIN phải gồm 4–6 chữ số.';
    case 'khoa':
      return 'ID login này đã bị quản trị viên khóa.';
    default:
      return 'ID login không hợp lệ.';
  }
}

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ loi?: string; id?: string; pair?: string; result?: string }>;
}) {
  const [id, query] = await Promise.all([currentAccount(), searchParams]);
  const initialHasPin = id ? await hasAccountPin(id).catch(() => false) : false;
  const prefilledId = typeof query.id === 'string' && idPattern.test(query.id) ? query.id : '';
  const pinRequiredHint = query.loi === 'pin-thieu' || query.loi === 'pin-sai';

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

          <PinSettingsCard initialHasPin={initialHasPin} buttonClassName={buttonStyle} />

          <QrPairForm
            action={approve}
            initialCode={typeof query.pair === 'string' ? query.pair.slice(0, 6) : ''}
            result={query.result}
            buttonClassName={buttonStyle}
          />
        </>
      ) : (
        <AccountLoginForm>
          <form action={login} className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6">
            {query.pair && (
              <>
                <p className="text-sm text-[var(--text-secondary)]">Đăng nhập để xác nhận ghép nối TV.</p>
                <input type="hidden" name="pair" value={query.pair} />
              </>
            )}
            <LoginFields defaultId={prefilledId} pinRequiredHint={pinRequiredHint} />
            {query.loi && (
              <p role="alert" className="text-sm text-[var(--accent-soft-text)]">
                {loginErrorMessage(query.loi)}
              </p>
            )}
            <button type="submit" className={buttonStyle}>Đăng nhập</button>
            <p className="text-sm text-[var(--text-muted)]">
              Nếu ID chưa bật PIN, bạn có thể để trống hoặc nhập luôn 4–6 số để đặt PIN bảo mật.
            </p>
          </form>
        </AccountLoginForm>
      )}
    </main>
  );
}
