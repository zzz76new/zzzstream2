import type { Metadata, Viewport } from 'next';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import BottomNav from '@/components/BottomNav';
import './globals.css';

export const metadata: Metadata = {
  title: 'StreamX - Xem Phim Online',
  description: 'Khám phá phim mới, phim bộ và phim lẻ trên StreamX.',
  referrer: 'no-referrer',
};

export const viewport: Viewport = { viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <body className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased transition-colors duration-200">
        <Sidebar />
        <div className="min-w-0 pb-24 lg:pb-0 lg:pl-60">
          <Navbar />
          <div className="pb-[env(safe-area-inset-bottom)] lg:pb-0">{children}</div>
        </div>
        <BottomNav />
      </body>
    </html>
  );
}
