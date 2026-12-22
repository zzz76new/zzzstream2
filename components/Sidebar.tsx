'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { History, Home, MonitorSmartphone, UserRound, Search } from 'lucide-react';
import BrandLogo from './BrandLogo';

const items = [
  { name: 'Trang chủ', href: '/', icon: Home },
  { name: 'Tìm kiếm', href: '/tim-kiem', icon: Search },
  { name: 'Đang xem', href: '/dang-xem', icon: History },
  { name: 'Đồng bộ', href: '/dong-bo', icon: MonitorSmartphone },
  { name: 'Tài khoản', href: '/tai-khoan', icon: UserRound },
];

export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="streamx-sidebar fixed top-0 left-0 z-30 hidden h-screen w-60 flex-col gap-7 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-5 transition-colors lg:flex">
      <Link href="/" className="streamx-sidebar-logo inline-flex w-fit items-center gap-2.5 rounded-xl px-2 py-1 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]">
        <BrandLogo className="streamx-sidebar-logo-full" />
        <BrandLogo compact className="streamx-sidebar-logo-compact hidden" />
      </Link>
      <nav aria-label="Điều hướng chính" className="streamx-sidebar-nav space-y-1.5">
        {items.map(({ name, href, icon: Icon }) => (
          <Link key={href} href={href} title={name} aria-label={name} aria-current={pathname === href ? 'page' : undefined}
            className="streamx-sidebar-link flex min-h-11 items-center gap-3 rounded-xl border border-transparent px-3.5 py-2.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] aria-[current=page]:border-[var(--accent-soft-border)] aria-[current=page]:bg-[var(--accent-soft-bg)] aria-[current=page]:text-[var(--accent-soft-text)]">
            <Icon className="streamx-sidebar-icon size-5 shrink-0" aria-hidden="true" />
            <span className="streamx-sidebar-label">{name}</span>
          </Link>
        ))}
      </nav>
    </aside>
  );
}
