'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth, useCart } from './Providers';
import { get, post, del } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { copy, href } from '@/lib/i18n';
import { Eligibility, Locale, Product } from '@/lib/types';

export function PurchasePanel({ product, locale }: { product: Product; locale: Locale }) {
  const t = copy(locale);
  const cart = useCart();
  const { user } = useAuth();
  const router = useRouter();
  const [qty, setQty] = useState(product.moq);
  const [elig, setElig] = useState<Eligibility | null>(null);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    const handle = setTimeout(() => {
      get<Eligibility>(`/products/${product.slug}/eligibility?qty=${qty}`).then(setElig).catch((error) => setNote(error.message));
    }, 150);
    return () => clearTimeout(handle);
  }, [product.slug, qty]);

  useEffect(() => {
    const key = 'pc_recent';
    const current = JSON.parse(localStorage.getItem(key) || '[]') as string[];
    localStorage.setItem(key, JSON.stringify([product.slug, ...current.filter((slug) => slug !== product.slug)].slice(0, 6)));
  }, [product.slug]);

  async function add(go?: boolean) {
    await cart.add(product.id, qty);
    setNote(locale === 'ar' ? 'أُضيف إلى السلة.' : 'Added to cart.');
    if (go) router.push(href(locale, '/checkout'));
  }

  async function wish() {
    if (!user) {
      router.push(href(locale, `/login?next=/product/${product.slug}`));
      return;
    }
    if (saved) await del(`/account/wishlist/${product.id}`);
    else await post(`/account/wishlist/${product.id}`);
    setSaved(!saved);
  }

  const mode = elig?.mode;
  return (
    <div className="rounded-3xl border border-line bg-card p-5">
      <p className="text-sm text-muted">{t.qty}</p>
      <div className="mt-2 flex items-center gap-3">
        <button type="button" className="btn btn-line h-11 w-11" onClick={() => setQty((value) => Math.max(1, value - 1))} aria-label="Decrease">−</button>
        <input className="h-11 w-28 text-center" inputMode="numeric" aria-label={t.qty} value={qty} onChange={(event) => setQty(Math.max(1, Number(event.target.value) || 1))} />
        <button type="button" className="btn btn-line h-11 w-11" onClick={() => setQty((value) => value + 1)} aria-label="Increase">+</button>
      </div>
      <dl className="mt-4 space-y-1 text-sm">
        <div className="flex justify-between"><dt>{t.moq}</dt><dd>{product.moq}</dd></div>
        <div className="flex justify-between"><dt>{t.lead}</dt><dd>{product.leadTimeDays} {t.days}</dd></div>
        <div className="flex justify-between"><dt>{t.stock}</dt><dd>{product.stockStatus.replaceAll('_', ' ')}</dd></div>
        <div className="flex justify-between font-semibold"><dt>{t.line}</dt><dd>{elig?.lineTotal ? formatQAR(elig.lineTotal) : '—'}</dd></div>
      </dl>
      {elig?.reason && <p className="mt-3 rounded-xl bg-[#F8E7DC] px-3 py-2 text-sm">{elig.reason}</p>}
      <div className="mt-4 flex flex-col gap-2">
        {mode === 'buy' && (
          <>
            <button type="button" className="btn btn-ink" onClick={() => add(false)}>{t.add}</button>
            <button type="button" className="btn btn-orange" onClick={() => add(true)}>{t.buy}</button>
          </>
        )}
        {mode === 'rfq' && (
          <Link className="btn btn-ink" href={href(locale, `/request-quote?product=${product.slug}&qty=${qty}`)}>{t.hero.quote}</Link>
        )}
        {mode === 'unavailable' && <button type="button" className="btn btn-line" disabled>{t.out}</button>}
        <button type="button" className="btn btn-line" onClick={wish}>{saved ? 'Saved' : 'Wishlist'}</button>
        <button type="button" className="text-sm font-semibold underline" onClick={() => navigator.clipboard.writeText(window.location.href)}>Share</button>
      </div>
      {note && <p className="mt-3 text-sm">{note}</p>}
    </div>
  );
}
