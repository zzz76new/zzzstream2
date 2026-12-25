import type { Metadata } from 'next';
import { ShieldAlert } from 'lucide-react';
import { listManagedAccounts } from '@/lib/accountRegistry';
import { isAdminAuthenticated, isAdminConfigured } from '@/lib/adminAuth';
import AdminDashboard from './AdminDashboard';
import AdminLoginForm from './AdminLoginForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Quản trị tài khoản · ZzzStream',
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  if (!isAdminConfigured()) {
    return (
      <main className="mx-auto w-full max-w-md px-[var(--safe-page-gutter)] py-10">
        <section className="space-y-3 rounded-2xl border border-[#e50914]/60 bg-[var(--bg-surface)] p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[#e50914]">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <h1 className="text-lg font-bold">Trang quản trị chưa được kích hoạt</h1>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Để bảo mật, hãy cấu hình biến môi trường <code className="text-[var(--text-primary)]">STREAMX_ADMIN_PASSWORD</code> (tối thiểu 8 ký tự) và <code className="text-[var(--text-primary)]">STREAMX_SESSION_SECRET</code> (tối thiểu 32 ký tự) trong Vercel Project Settings (hoặc <code className="text-[var(--text-primary)]">.env.local</code> khi chạy local).
          </p>
        </section>
      </main>
    );
  }

  if (!await isAdminAuthenticated()) {
    return (
      <main className="mx-auto w-full max-w-md px-[var(--safe-page-gutter)] py-10">
        <AdminLoginForm />
      </main>
    );
  }

  const usingMemoryFallback = !(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  const accounts = await listManagedAccounts().catch(() => []);

  return <AdminDashboard initialAccounts={accounts} usingMemoryFallback={usingMemoryFallback} />;
}
