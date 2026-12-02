'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { href } from '@/lib/i18n';
import { Locale } from '@/lib/types';

export function SideNav({ title, items, children }: { title: string; items: Array<[string, string]>; children: React.ReactNode }) {
  const locale = (useParams().locale as Locale) === 'ar' ? 'ar' : 'en';
  const path = usePathname();
  return (
    <div className="container-page grid gap-8 py-10 md:grid-cols-[220px_1fr]">
      <aside>
        <p className="text-sm font-semibold text-orange">{title}</p>
        <nav className="mt-3 flex flex-col gap-1" aria-label={title}>
          {items.map(([label, to]) => {
            const dest = href(locale, to);
            const active = path === dest || (to !== '/account' && to !== '/admin' && to !== '/factory' && path.startsWith(dest));
            return (
              <Link key={to} href={dest} className={`rounded-xl px-3 py-2 text-sm ${active ? 'bg-ink text-white' : 'hover:bg-white'}`}>{label}</Link>
            );
          })}
        </nav>
      </aside>
      <div>{children}</div>
    </div>
  );
}
