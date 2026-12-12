import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PurchasePanel } from '@/components/PurchasePanel';
import { ApiError } from '@/lib/api';
import { serverGet } from '@/lib/server-api';
import { formatQAR } from '@/lib/currency';
import { copy, href, locName } from '@/lib/i18n';
import { Locale, Product } from '@/lib/types';

async function load(slug: string) {
  return serverGet<Product>(`/products/${slug}`);
}

export async function generateMetadata({ params }: { params: { locale: Locale; slug: string } }): Promise<Metadata> {
  try {
    const product = await load(params.slug);
    const name = locName(params.locale, product);
    return {
      title: name,
      description: params.locale === 'ar' ? product.descriptionAr : product.description,
      alternates: { canonical: `/${params.locale}/product/${product.slug}`, languages: { en: `/en/product/${product.slug}`, ar: `/ar/product/${product.slug}` } },
      openGraph: { title: name, locale: params.locale === 'ar' ? 'ar_QA' : 'en_QA' },
    };
  } catch {
    return { title: 'Product' };
  }
}

export default async function ProductPage({ params }: { params: { locale: Locale; slug: string } }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  const t = copy(locale);
  let product: Product;
  try {
    product = await load(params.slug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const description = locale === 'ar' ? product.descriptionAr : product.description;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: locName(locale, product),
    description,
    sku: product.slug,
    brand: product.factory.name,
    offers: product.price ? { '@type': 'Offer', priceCurrency: 'QAR', price: product.price, availability: product.stockStatus === 'out_of_stock' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' } : undefined,
  };
  return (
    <article className="container-page grid gap-8 py-10 lg:grid-cols-[1.2fr_0.8fr]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div>
        <img src={product.imageUrl || '/images/mailer.svg'} alt={locName(locale, product)} className="w-full rounded-3xl border border-line bg-[#EFEAE3] object-cover" />
        <h1 className="mt-6 text-4xl font-semibold tracking-tight">{locName(locale, product)}</h1>
        <p className="mt-2 text-muted">
          <Link className="underline" href={href(locale, `/supplier/${product.factory.slug}`)}>{locName(locale, product.factory)}</Link>
          {' · '}{product.factory.city}{product.factory.verified ? ' · Verified' : ''}
        </p>
        <p className="mt-4 max-w-2xl leading-relaxed">{description}</p>
        <h2 className="mt-8 text-xl font-semibold">{t.specs}</h2>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {[
              ['Material', product.material],
              ['Dimensions', product.dimensions],
              ['Colour', product.colour],
              [t.moq, String(product.moq)],
              [t.lead, `${product.leadTimeDays} ${t.days}`],
              ['Direct purchase up to', product.directPurchaseThreshold ? String(product.directPurchaseThreshold) : t.quoteOnly],
              ['List price', product.price ? formatQAR(product.price) : t.quoteOnly],
            ].map(([label, value]) => (
              <tr key={label} className="border-b border-line">
                <th className="py-2 pe-4 text-start font-medium text-muted">{label}</th>
                <td className="py-2">{value || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {product.priceTiers.length > 0 && (
          <>
            <h2 className="mt-8 text-xl font-semibold">{t.tiers}</h2>
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-start text-muted"><th className="py-2 text-start">{t.qty}</th><th className="py-2 text-start">QAR</th></tr></thead>
              <tbody>
                <tr className="border-t border-line"><td className="py-2">{product.moq}+</td><td>{product.price ? formatQAR(product.price) : '—'}</td></tr>
                {product.priceTiers.map((tier) => (
                  <tr key={tier.minQty} className="border-t border-line"><td className="py-2">{tier.minQty}+</td><td>{formatQAR(tier.price)}</td></tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {product.related && product.related.length > 0 && (
          <div className="mt-10">
            <h2 className="text-xl font-semibold">{t.related}</h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {product.related.map((item) => (
                <Link key={item.id} href={href(locale, `/product/${item.slug}`)} className="rounded-2xl border border-line p-3">
                  <img src={item.imageUrl || '/images/mailer.svg'} alt="" className="aspect-square w-full rounded-xl object-cover" />
                  <span className="mt-2 block font-medium">{locName(locale, item)}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
      <PurchasePanel product={product} locale={locale} />
    </article>
  );
}
