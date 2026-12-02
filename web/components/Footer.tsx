import Link from 'next/link';
import { Logo } from './Logo';
import { copy, href } from '@/lib/i18n';
import { Locale } from '@/lib/types';

export function Footer({ locale }: { locale: Locale }) {
  const t = copy(locale);
  const links = [
    [t.footer.about, '/about'],
    [t.footer.how, '/how-it-works'],
    [t.footer.contact, '/contact'],
    [t.footer.faq, '/faq'],
    [t.footer.terms, '/terms'],
    [t.footer.privacy, '/privacy'],
    [t.footer.shipping, '/shipping-returns'],
  ] as const;
  return (
    <footer className="mt-20 border-t border-line">
      <div className="container-page flex flex-col gap-8 py-10 md:flex-row md:items-start md:justify-between">
        <div>
          <Logo href={href(locale, '/')} />
          <p className="mt-3 max-w-sm text-sm text-muted">{t.hero.body}</p>
        </div>
        <nav className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm font-medium" aria-label="Footer">
          {links.map(([label, path]) => (
            <Link key={path} href={href(locale, path)} className="hover:text-orange">{label}</Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
