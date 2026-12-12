import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { serverGet } from '@/lib/server-api';
import { formatQAR } from '@/lib/currency';
import { copy, href, locName } from '@/lib/i18n';
import { FactoryCard, Locale, Product } from '@/lib/types';

export async function generateMetadata({ params }: { params: { slug: string; locale: string } }): Promise<Metadata> {
  return { title: params.slug, alternates: { canonical: `/${params.locale}/supplier/${params.slug}` } };
}

export default async function SupplierPage({ params }: { params: { locale: Locale; slug: string } }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  const t = copy(locale);
  let factory: FactoryCard & { products: Product[] };
  try {
    factory = await serverGet(`/factories/${params.slug}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const description = locale === 'ar' ? factory.descriptionAr : factory.description;
  return (
    <div className="container-page py-10">
      <p className="text-sm font-semibold text-orange">{factory.verified ? 'Verified factory' : 'Factory'}</p>
      <h1 className="mt-2 text-4xl font-semibold">{locName(locale, factory)}</h1>
      <p className="mt-2 text-muted">{factory.city} · {factory.leadTimeDays} {t.days}</p>
      <p className="mt-4 max-w-2xl leading-relaxed">{description}</p>
      <dl className="mt-6 grid gap-3 text-sm md:grid-cols-3">
        <div className="rounded-2xl border border-line p-4"><dt className="text-muted">Capabilities</dt><dd>{factory.capabilities}</dd></div>
        <div className="rounded-2xl border border-line p-4"><dt className="text-muted">Certifications</dt><dd>{factory.certifications || '—'}</dd></div>
        <div className="rounded-2xl border border-line p-4"><dt className="text-muted">Direct purchase</dt><dd>{factory.acceptsDirectPurchase ? 'Yes' : 'Quote only'}</dd></div>
      </dl>
      <h2 className="mt-10 text-2xl font-semibold">Catalogue</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {factory.products.map((product) => (
          <Link key={product.id} href={href(locale, `/product/${product.slug}`)} className="rounded-2xl border border-line p-3">
            <img src={product.imageUrl || '/images/mailer.svg'} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" />
            <p className="mt-2 font-semibold">{locName(locale, product)}</p>
            <p className="text-sm">{product.price ? formatQAR(product.price) : t.quoteOnly}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
