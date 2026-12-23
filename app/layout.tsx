import type { Metadata, Viewport } from 'next';
import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';
import BottomNav from '@/components/BottomNav';
import SiteFooter from '@/components/SiteFooter';
import DeviceSyncRuntime from '@/components/DeviceSyncRuntime';
import SessionPersistence from '@/components/SessionPersistence';
import AppUpdateNotifier from '@/components/AppUpdateNotifier';
import BrandIntro from '@/components/BrandIntro';
import TvDpadNav from '@/components/TvDpadNav';
import './globals.css';

export const metadata: Metadata = {
  title: 'ZzzStream - Xem Phim Online',
  description: 'Khám phá phim mới, phim bộ và phim lẻ trên ZzzStream — tối ưu cho Laptop, Mobile và TV.',
  referrer: 'no-referrer',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#09090b',
};

const tvModeScript = `(function(){try{var ua=navigator.userAgent||'';var q=new URLSearchParams(location.search).get('mode');if(q==='tv')sessionStorage.setItem('zzzstream:mode','tv');else if(q==='mobile')sessionStorage.setItem('zzzstream:mode','mobile');var s=sessionStorage.getItem('zzzstream:mode');var isApkTv=/ZzzStreamTV/i.test(ua);var isApkMobile=/ZzzStreamMobile/i.test(ua);var uaTv=/Android TV|GoogleTV|Leanback|AFT[A-Z]|BRAVIA|SmartTV|SMART-TV|Tizen|Web0S|NetCast|MiBOX|MiTV|Roku|AppleTV|Shield|HbbTV|CrKey/i.test(ua);var isTv=isApkTv||s==='tv'||(!isApkMobile&&!s&&uaTv);if(isTv){document.documentElement.classList.add('is-tv');}else if(location.pathname==='/'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){var seen=false;try{seen=Boolean(sessionStorage.getItem('streamx:brand-intro:v5'));}catch(e){}if(!seen){document.documentElement.classList.add('zzz-intro-pending');setTimeout(function(){document.documentElement.classList.remove('zzz-intro-pending');},1500);}}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preload" as="audio" href="/intro-sound.mp3" />
        <script dangerouslySetInnerHTML={{ __html: tvModeScript }} />
      </head>
      <body className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased transition-colors duration-200">
        <SessionPersistence />
        <DeviceSyncRuntime />
        <TvDpadNav />
        <BrandIntro />
        <Sidebar />
        <div className="streamx-shell flex min-h-dvh w-full min-w-0 max-w-full flex-col pb-28 lg:pb-0 lg:pl-60">
          <Navbar />
          <div className="flex-1">{children}</div>
          <div className="pb-[env(safe-area-inset-bottom)] lg:pb-0">
            <SiteFooter />
          </div>
        </div>
        <BottomNav />
        <AppUpdateNotifier />
      </body>
    </html>
  );
}
