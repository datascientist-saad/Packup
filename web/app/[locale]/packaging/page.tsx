import type { Metadata } from 'next';
import { Catalogue } from '@/components/Catalogue';
import { copy } from '@/lib/i18n';
import { Locale } from '@/lib/types';

export const metadata: Metadata = { title: 'Packaging' };

export default function PackagingPage({ params, searchParams }: { params: { locale: Locale }; searchParams: Record<string, string | string[] | undefined> }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  return <Catalogue locale={locale} searchParams={searchParams} title={copy(locale).nav.packaging} />;
}
