'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { Logo } from './Logo';
import { useAuth } from './Providers';
import { useCart } from './Providers';
import { get } from '@/lib/api';
import { copy, href } from '@/lib/i18n';
import { Locale } from '@/lib/types';

export function Header({ locale }: { locale: Locale }) {
  const t = copy(locale);
  const path = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const cart = useCart();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<{ products: Array<{ slug: string; name: string; nameAr: string }>; categories: Array<{ slug: string; name: string; nameAr: string }> }>({ products: [], categories: [] });

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setHits({ products: [], categories: [] });
      return;
    }
    const handle = setTimeout(() => {
      get<typeof hits>(`/search/suggest?q=${encodeURIComponent(q.trim())}`).then(setHits).catch(() => undefined);
    }, 200);
    return () => clearTimeout(handle);
  }, [q]);

  function onSearch(event: FormEvent) {
    event.preventDefault();
    if (!q.trim()) return;
    router.push(href(locale, `/search?q=${encodeURIComponent(q.trim())}`));
    setQ('');
  }

  const other = locale === 'ar' ? 'en' : 'ar';
  const switched = path.replace(/^\/(en|ar)/, `/${other}`);
  const links = [
    [t.nav.packaging, '/packaging'],
    [t.nav.services, '/services'],
    [t.nav.gallery, '/gallery'],
    [t.nav.vendors, '/for-vendors'],
  ] as const;
  const accountHref = !user
    ? '/login'
    : !user.onboardingCompleted
      ? '/onboarding'
      : user.role === 'ADMIN'
        ? '/admin'
        : user.role === 'FACTORY'
          ? '/factory'
          : '/account';

  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-paper/95 backdrop-blur">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="mx-auto grid h-[76px] w-full max-w-[1240px] grid-cols-[auto_1fr_auto] items-center gap-4 px-5 md:px-8">
        <Logo href={href(locale, '/')} />
        <nav className="hidden items-center justify-center gap-8 text-[15px] font-medium md:flex" aria-label="Primary">
          {links.map(([label, to]) => (
            <Link key={to} href={href(locale, to)} className="hover:text-orange">
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center justify-end gap-3">
          <form onSubmit={onSearch} className="relative hidden lg:block">
            <label htmlFor="site-search" className="sr-only">{t.search}</label>
            <input id="site-search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={t.search} className="h-10 w-44 rounded-full border-line bg-white px-4 text-sm" />
            {(hits.products.length > 0 || hits.categories.length > 0) && (
              <div className="absolute end-0 top-12 z-20 w-72 rounded-2xl border border-line bg-white p-2 shadow-card">
                {hits.categories.map((category) => (
                  <Link key={category.slug} href={href(locale, `/category/${category.slug}`)} className="block rounded-lg px-3 py-2 text-sm hover:bg-paper" onClick={() => setQ('')}>
                    {locale === 'ar' ? category.nameAr : category.name}
                  </Link>
                ))}
                {hits.products.map((product) => (
                  <Link key={product.slug} href={href(locale, `/product/${product.slug}`)} className="block rounded-lg px-3 py-2 text-sm hover:bg-paper" onClick={() => setQ('')}>
                    {locale === 'ar' ? product.nameAr : product.name}
                  </Link>
                ))}
              </div>
            )}
          </form>
          <Link href={switched} className="hidden text-sm font-semibold md:inline" hrefLang={other}>
            {t.language}
          </Link>
          <Link href={href(locale, accountHref)} className="hidden text-sm font-semibold md:inline">
            {user ? user.name.split(' ')[0] : t.nav.signIn}
          </Link>
          <Link href={href(locale, '/cart')} className="hidden text-sm font-semibold md:inline">
            {t.nav.cart}{cart.lines.length ? ` (${cart.lines.length})` : ''}
          </Link>
          <Link href={href(locale, '/request-quote')} className="btn btn-orange hidden h-10 px-4 text-sm md:inline-flex">
            {t.nav.quote}
          </Link>
          <button type="button" className="grid h-10 w-10 place-items-center md:hidden" aria-expanded={open} aria-label="Menu" onClick={() => setOpen((value) => !value)}>
            <span className="block h-0.5 w-5 bg-ink shadow-[0_6px_0_#161616,0_-6px_0_#161616]" />
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-line bg-paper px-5 py-4 md:hidden">
          <form onSubmit={onSearch} className="mb-4">
            <label htmlFor="mobile-search" className="sr-only">{t.search}</label>
            <input id="mobile-search" value={q} onChange={(event) => setQ(event.target.value)} placeholder={t.search} />
          </form>
          <div className="flex flex-col gap-3 text-lg font-medium">
            {links.map(([label, to]) => (
              <Link key={to} href={href(locale, to)}>{label}</Link>
            ))}
            <Link href={href(locale, '/cart')}>{t.nav.cart}</Link>
            <Link href={href(locale, accountHref)}>{user ? user.name : t.nav.signIn}</Link>
            <Link href={switched}>{t.language}</Link>
            <Link href={href(locale, '/request-quote')} className="btn btn-orange mt-2">{t.nav.quote}</Link>
          </div>
        </div>
      )}
    </header>
  );
}
