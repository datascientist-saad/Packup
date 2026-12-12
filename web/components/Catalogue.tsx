import Link from 'next/link';
import { serverGet } from '@/lib/server-api';
import { formatQAR } from '@/lib/currency';
import { copy, href, locName } from '@/lib/i18n';
import { Locale, Product } from '@/lib/types';

type Response = {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  facets: {
    categories: Array<{ slug: string; name: string; nameAr: string; count: number }>;
    factories: Array<{ slug: string; name: string; count: number }>;
    materials: string[];
  };
};

export async function Catalogue({
  locale,
  searchParams,
  lockedCategory,
  title,
}: {
  locale: Locale;
  searchParams: Record<string, string | string[] | undefined>;
  lockedCategory?: string;
  title: string;
}) {
  const t = copy(locale);
  const one = (key: string) => {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] || '' : value || '';
  };
  const query = new URLSearchParams();
  const category = lockedCategory || one('category');
  if (category) query.set('category', category);
  for (const key of ['q', 'factory', 'material', 'industry', 'stock', 'instant', 'minPrice', 'maxPrice', 'maxMoq', 'maxLead', 'sort', 'page', 'view']) {
    const value = one(key);
    if (value) query.set(key, value);
  }
  const data = await serverGet<Response>(`/products?${query.toString()}`);
  const view = one('view') === 'list' ? 'list' : 'grid';
  const action = href(locale, lockedCategory ? `/category/${lockedCategory}` : '/packaging');

  return (
    <div className="container-page grid gap-8 py-10 lg:grid-cols-[240px_1fr]">
      <form action={action} className="space-y-4 rounded-2xl border border-line bg-card p-4">
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm text-muted">{data.total}</p>
        {lockedCategory && <input type="hidden" name="category" value={lockedCategory} />}
        <label htmlFor="q">{t.search}</label>
        <input id="q" name="q" defaultValue={one('q')} />
        <label htmlFor="sort">{t.sort}</label>
        <select id="sort" name="sort" defaultValue={one('sort') || 'newest'}>
          <option value="newest">Newest</option>
          <option value="price_asc">Price</option>
          <option value="price_desc">Price high</option>
          <option value="moq">MOQ</option>
          <option value="lead">Lead time</option>
        </select>
        <label htmlFor="category">{locale === 'ar' ? 'التصنيف' : 'Category'}</label>
        <select id="category" name="category" defaultValue={category}>
          <option value="">{locale === 'ar' ? 'الكل' : 'All'}</option>
          {data.facets.categories.map((item) => (
            <option key={item.slug} value={item.slug}>{locName(locale, item)} ({item.count})</option>
          ))}
        </select>
        <label htmlFor="factory">{locale === 'ar' ? 'المصنع' : 'Factory'}</label>
        <select id="factory" name="factory" defaultValue={one('factory')}>
          <option value="">{locale === 'ar' ? 'الكل' : 'All'}</option>
          {data.facets.factories.map((item) => (
            <option key={item.slug} value={item.slug}>{item.name} ({item.count})</option>
          ))}
        </select>
        <label htmlFor="material">{locale === 'ar' ? 'الخامة' : 'Material'}</label>
        <select id="material" name="material" defaultValue={one('material')}>
          <option value="">{locale === 'ar' ? 'الكل' : 'All'}</option>
          {data.facets.materials.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <label htmlFor="stock">{t.stock}</label>
        <select id="stock" name="stock" defaultValue={one('stock')}>
          <option value="">{locale === 'ar' ? 'الكل' : 'All'}</option>
          <option value="available">available</option>
          <option value="limited">limited</option>
          <option value="out_of_stock">out_of_stock</option>
        </select>
        <label htmlFor="instant">{locale === 'ar' ? 'الشراء' : 'Purchase'}</label>
        <select id="instant" name="instant" defaultValue={one('instant')}>
          <option value="">{locale === 'ar' ? 'الكل' : 'All'}</option>
          <option value="true">{t.buyNow}</option>
          <option value="false">{t.quoteOnly}</option>
        </select>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="minPrice">Min</label>
            <input id="minPrice" name="minPrice" defaultValue={one('minPrice')} inputMode="decimal" />
          </div>
          <div>
            <label htmlFor="maxPrice">Max</label>
            <input id="maxPrice" name="maxPrice" defaultValue={one('maxPrice')} inputMode="decimal" />
          </div>
        </div>
        <label htmlFor="maxMoq">{t.moq}</label>
        <input id="maxMoq" name="maxMoq" defaultValue={one('maxMoq')} inputMode="numeric" />
        <label htmlFor="maxLead">{t.lead}</label>
        <input id="maxLead" name="maxLead" defaultValue={one('maxLead')} inputMode="numeric" />
        <input type="hidden" name="view" value={view} />
        <button className="btn btn-ink w-full" type="submit">{t.filters}</button>
      </form>
      <div>
        <div className="mb-4 flex justify-end gap-2 text-sm">
          <Link className={view === 'grid' ? 'font-semibold' : ''} href={`${action}?${new URLSearchParams({ ...Object.fromEntries(query), view: 'grid' })}`}>Grid</Link>
          <Link className={view === 'list' ? 'font-semibold' : ''} href={`${action}?${new URLSearchParams({ ...Object.fromEntries(query), view: 'list' })}`}>List</Link>
        </div>
        {data.items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-line p-10 text-center">
            <p className="text-lg font-semibold">{t.empty}</p>
            <Link href={href(locale, '/request-quote')} className="mt-4 inline-block font-semibold underline">{t.emptyCta}</Link>
          </div>
        ) : (
          <div className={view === 'list' ? 'space-y-3' : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'}>
            {data.items.map((product) => (
              <Link key={product.id} href={href(locale, `/product/${product.slug}`)} className={`rounded-2xl border border-line bg-card ${view === 'list' ? 'flex gap-4 p-3' : 'p-3'}`}>
                <img src={product.imageUrl || '/images/mailer.svg'} alt="" className={view === 'list' ? 'h-24 w-24 rounded-xl object-cover' : 'aspect-square w-full rounded-xl object-cover'} />
                <span>
                  <span className="block font-semibold">{locName(locale, product)}</span>
                  <span className="block text-sm text-muted">{product.factory.name} · {product.moq} {t.moq}</span>
                  <span className="mt-1 block text-sm">{product.price ? formatQAR(product.price) : t.quoteOnly}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
        <div className="mt-6 flex gap-3">
          {data.page > 1 && <Link className="btn btn-line" href={`${action}?${new URLSearchParams({ ...Object.fromEntries(query), page: String(data.page - 1) })}`}>{locale === 'ar' ? 'السابق' : 'Previous'}</Link>}
          {data.page * data.pageSize < data.total && <Link className="btn btn-line" href={`${action}?${new URLSearchParams({ ...Object.fromEntries(query), page: String(data.page + 1) })}`}>{locale === 'ar' ? 'التالي' : 'Next'}</Link>}
        </div>
      </div>
    </div>
  );
}
