import { Footer } from './Footer';
import { Header } from './Header';
import { Locale } from '@/lib/types';

export function SiteFrame({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <>
      <Header locale={locale} />
      <main id="main">{children}</main>
      <Footer locale={locale} />
    </>
  );
}
