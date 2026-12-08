'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { History, Home, Search } from 'lucide-react';

const items = [
  { name: 'Trang chủ', href: '/', icon: Home },
  { name: 'Tìm kiếm', href: '/tim-kiem', icon: Search },
  { name: 'Đang xem', href: '/dang-xem', icon: History },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-50 flex min-h-[calc(4rem+env(safe-area-inset-bottom))] items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-header)] px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
      {items.map(({ name, href, icon: Icon }) => (
        <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
          className="flex min-h-12 min-w-16 flex-col items-center justify-center rounded-xl px-2 py-1.5 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] aria-[current=page]:bg-[var(--accent-soft-bg)] aria-[current=page]:text-[var(--accent-soft-text)]">
          <Icon className="size-5" aria-hidden="true" />
          <span className="mt-1 text-[11px] font-medium leading-none">{name}</span>
        </Link>
      ))}
    </nav>
  );
}
