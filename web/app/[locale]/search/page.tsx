import Link from 'next/link';
import { serverGet } from '@/lib/server-api';
import { formatQAR } from '@/lib/currency';
import { copy, href, locName } from '@/lib/i18n';
import { Locale, Product } from '@/lib/types';

export default async function SearchPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { q?: string } }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  const t = copy(locale);
  const q = searchParams.q || '';
  let items: Product[] = [];
  if (q.trim().length >= 2) {
    try {
      const result = await serverGet<{ items: Product[] }>(`/search?q=${encodeURIComponent(q.trim())}`);
      items = result.items;
    } catch {
      items = [];
    }
  }
  return (
    <div className="container-page py-10">
      <h1 className="text-4xl font-semibold">{t.search}</h1>
      <form className="mt-4 flex gap-2" action={href(locale, '/search')}>
        <label htmlFor="q" className="sr-only">{t.search}</label>
        <input id="q" name="q" defaultValue={q} />
        <button className="btn btn-ink" type="submit">Search</button>
      </form>
      {q && items.length === 0 && (
        <div className="mt-8 rounded-3xl border border-dashed border-line p-8">
          <p className="font-semibold">{t.empty}</p>
          <div className="mt-3 flex gap-4 text-sm">
            <Link className="underline" href={href(locale, '/packaging')}>{t.allPackaging}</Link>
            <Link className="underline" href={href(locale, '/request-quote')}>{t.emptyCta}</Link>
          </div>
        </div>
      )}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((product) => (
          <Link key={product.id} href={href(locale, `/product/${product.slug}`)} className="rounded-2xl border border-line bg-card p-3">
            <img src={product.imageUrl || '/images/mailer.svg'} alt="" className="aspect-square w-full rounded-xl object-cover" />
            <p className="mt-2 font-semibold">{locName(locale, product)}</p>
            <p className="text-sm text-muted">{product.factory.name}</p>
            <p className="text-sm">{product.price ? formatQAR(product.price) : t.quoteOnly}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
