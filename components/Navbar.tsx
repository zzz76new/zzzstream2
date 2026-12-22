'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import SmartSearch from './SmartSearch';
import BrandLogo from './BrandLogo';
import { Moon, Sun } from 'lucide-react';
import { saveTheme, useThemePreference } from '@/lib/viewerPreferences';

export default function Navbar() {
  const isDark = useThemePreference() !== 'light';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  return (
    <header className="streamx-navbar streamx-page-gutters sticky top-0 z-40 w-full max-w-full bg-[var(--bg-header)] backdrop-blur-xl border-b border-[var(--border-subtle)] pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] transition-colors duration-200">
      <div className="streamx-navbar-inner flex md:grid md:grid-cols-12 items-center justify-between w-full max-w-[1440px] mx-auto gap-2 sm:gap-4 min-w-0">
        {/* BÊN TRÁI: Thương hiệu ZzzStream (mobile) */}
        <div className="streamx-navbar-brand-desktop md:col-span-3 flex items-center justify-start shrink-0">
          <Link href="/" className="inline-flex min-h-12 min-w-12 items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] lg:hidden">
            <BrandLogo compact />
          </Link>
        </div>

        {/* CHÍNH GIỮA: Thanh Tìm Kiếm */}
        <div className="flex-1 min-w-0 md:col-span-6 flex justify-center">
          <SmartSearch />
        </div>

        {/* BÊN PHẢI: Chế độ sáng/tối */}
        <div className="md:col-span-3 flex min-w-0 items-center justify-end gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => saveTheme(isDark ? 'light' : 'dark')}
            aria-label={isDark ? 'Chuyển sang Chế độ Sáng' : 'Chuyển sang Chế độ Tối'}
            aria-pressed={!isDark}
            title={isDark ? 'Chuyển sang Chế độ Sáng' : 'Chuyển sang Chế độ Tối'}
            className="inline-flex items-center justify-center min-w-[48px] min-h-[48px] rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95 transition-colors border border-transparent hover:border-[var(--border-strong)] shrink-0"
          >
            {isDark ? (
              <Sun className="w-5 h-5 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5 text-indigo-600" aria-hidden="true" />
            )}
          </button>

        </div>
      </div>
    </header>
  );
}
