import type { Metadata } from 'next';
import { Catalogue } from '@/components/Catalogue';
import { serverGet } from '@/lib/server-api';
import { locName } from '@/lib/i18n';
import { Category, Locale } from '@/lib/types';

export async function generateMetadata({ params }: { params: { locale: Locale; slug: string } }): Promise<Metadata> {
  try {
    const categories = await serverGet<Category[]>('/categories');
    const category = categories.find((item) => item.slug === params.slug);
    const name = category ? locName(params.locale, category) : 'Category';
    return { title: name, alternates: { canonical: `/${params.locale}/category/${params.slug}` } };
  } catch {
    return { title: 'Category' };
  }
}

export default async function CategoryPage({ params, searchParams }: { params: { locale: Locale; slug: string }; searchParams: Record<string, string | string[] | undefined> }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  let title = params.slug;
  try {
    const categories = await serverGet<Category[]>('/categories');
    const category = categories.find((item) => item.slug === params.slug);
    if (category) title = locName(locale, category);
  } catch {
    title = params.slug;
  }
  return <Catalogue locale={locale} searchParams={searchParams} lockedCategory={params.slug} title={title} />;
}
