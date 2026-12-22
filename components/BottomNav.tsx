'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { History, Home, Search, UserRound } from 'lucide-react';

const items = [
  { name: 'Trang chủ', href: '/', icon: Home },
  { name: 'Tìm kiếm', href: '/tim-kiem', icon: Search },
  { name: 'Đang xem', href: '/dang-xem', icon: History },
  { name: 'Tài khoản', href: '/tai-khoan', icon: UserRound },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <div className="streamx-bottom-nav pointer-events-none fixed inset-x-0 bottom-0 z-50 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-1 lg:hidden">
      <nav
        aria-label="Điều hướng chính"
        className="liquid-glass pointer-events-auto mx-auto grid w-full max-w-md grid-cols-4 items-stretch rounded-2xl p-1.5"
      >
        {items.map(({ name, href, icon: Icon }) => {
          const isCurrent = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={isCurrent ? 'page' : undefined}
              className="group relative flex min-h-12 min-w-0 flex-col items-center justify-center rounded-xl px-1 py-1.5 text-[var(--text-secondary)] transition-[background-color,color,transform] duration-200 hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-90 aria-[current=page]:bg-[var(--accent-solid)] aria-[current=page]:text-white aria-[current=page]:font-semibold"
            >
              <Icon className="size-5 shrink-0 transition-transform duration-200 group-aria-[current=page]:scale-110" aria-hidden="true" />
              <span className="mt-1 whitespace-nowrap text-[11px] font-medium leading-tight">{name}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
