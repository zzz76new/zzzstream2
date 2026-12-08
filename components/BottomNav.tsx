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
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1 lg:hidden">
      <nav
        aria-label="Điều hướng chính"
        className="liquid-glass pointer-events-auto mx-auto flex max-w-md items-center justify-around rounded-2xl p-1.5"
      >
        {items.map(({ name, href, icon: Icon }) => {
          const isCurrent = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={isCurrent ? 'page' : undefined}
              className="flex min-h-12 min-w-[76px] flex-1 flex-col items-center justify-center rounded-xl px-2 py-1.5 text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] aria-[current=page]:bg-[var(--accent-solid)] aria-[current=page]:text-white aria-[current=page]:font-semibold"
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className="mt-1 text-[11px] font-medium leading-none">{name}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
