'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCart } from '@/components/Providers';
import { formatQAR } from '@/lib/currency';
import { href, locName } from '@/lib/i18n';
import { useData, PanelState } from '@/lib/use-data';
import { Locale, Product } from '@/lib/types';

export default function WishlistPage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const cart = useCart();
  const { data, error, loading } = useData<Product[]>('/account/wishlist');
  return (
    <div>
      <h1 className="text-3xl font-semibold">Wishlist</h1>
      <div className="mt-4">
        <PanelState loading={loading} error={error} empty={data?.length === 0}>
          <ul className="space-y-3">
            {data?.map((product) => (
              <li key={product.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line p-3">
                <Link href={href(locale, `/product/${product.slug}`)} className="font-semibold">{locName(locale, product)}</Link>
                <span className="text-sm">{product.price ? formatQAR(product.price) : 'Quote'}</span>
                <button type="button" className="text-sm underline" onClick={() => cart.add(product.id, product.moq)}>Move to cart</button>
              </li>
            ))}
          </ul>
        </PanelState>
      </div>
    </div>
  );
}
