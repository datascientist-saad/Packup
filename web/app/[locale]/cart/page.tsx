'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCart } from '@/components/Providers';
import { formatQAR } from '@/lib/currency';
import { copy, href, locName } from '@/lib/i18n';
import { Locale } from '@/lib/types';

export default function CartPage() {
  const locale = (useParams().locale as Locale) === 'ar' ? 'ar' : 'en';
  const t = copy(locale);
  const cart = useCart();
  const groups = new Map<string, typeof cart.lines>();
  for (const line of cart.lines) {
    const key = line.product.factory.name;
    groups.set(key, [...(groups.get(key) || []), line]);
  }
  const blocked = cart.lines.some((line) => line.eligibility.mode !== 'buy');
  const total = cart.lines.reduce((sum, line) => sum + Number(line.eligibility.lineTotal || 0), 0);

  return (
    <div className="container-page py-10">
      <h1 className="text-4xl font-semibold">{t.cart}</h1>
      {cart.loading ? (
        <div className="mt-6 space-y-3"><div className="skel h-24" /><div className="skel h-24" /></div>
      ) : cart.lines.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-line p-10 text-center">
          <p>{t.emptyCart}</p>
          <Link href={href(locale, '/packaging')} className="mt-4 inline-block font-semibold underline">{t.hero.browse}</Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
          <div className="space-y-6">
            {[...groups.entries()].map(([factory, lines]) => (
              <section key={factory} className="rounded-3xl border border-line bg-card p-4">
                <h2 className="font-semibold">{factory}</h2>
                <p className="text-sm text-muted">{Math.max(...lines.map((line) => line.product.leadTimeDays))} {t.days}</p>
                <ul className="mt-3 divide-y divide-line">
                  {lines.map((line) => (
                    <li key={line.productId} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
                      <img src={line.product.imageUrl || '/images/mailer.svg'} alt="" className="h-16 w-16 rounded-xl object-cover" />
                      <div className="flex-1">
                        <Link href={href(locale, `/product/${line.product.slug}`)} className="font-semibold">{locName(locale, line.product)}</Link>
                        {line.eligibility.mode !== 'buy' && <p className="mt-1 text-sm text-[#8A3B12]">{line.eligibility.reason}</p>}
                        {line.eligibility.mode === 'rfq' && (
                          <Link className="text-sm underline" href={href(locale, `/request-quote?product=${line.product.slug}&qty=${line.quantity}`)}>{t.hero.quote}</Link>
                        )}
                      </div>
                      <input className="w-24" aria-label={t.qty} type="number" min={1} value={line.quantity} onChange={(event) => cart.setQty(line, Number(event.target.value))} />
                      <p className="w-28 text-sm">{line.eligibility.lineTotal ? formatQAR(line.eligibility.lineTotal) : '—'}</p>
                      <button type="button" className="text-sm underline" onClick={() => cart.remove(line)}>{t.remove}</button>
                      <button type="button" className="text-sm underline" onClick={() => cart.saveForLater(line)}>{t.save}</button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {cart.later.length > 0 && (
              <section>
                <h2 className="font-semibold">{t.saved}</h2>
                {cart.later.map((line) => (
                  <div key={line.productId} className="mt-2 flex items-center justify-between rounded-2xl border border-line px-3 py-2">
                    <span>{locName(locale, line.product)}</span>
                    <button type="button" className="text-sm underline" onClick={() => cart.moveToCart(line)}>{t.add}</button>
                  </div>
                ))}
              </section>
            )}
          </div>
          <aside className="h-fit rounded-3xl border border-line bg-card p-5">
            <p className="flex justify-between font-semibold"><span>{t.subtotal}</span><span>{formatQAR(total)}</span></p>
            {blocked && <p className="mt-3 text-sm text-[#8A3B12]">Remove items that cannot be bought directly, or request a quote for them.</p>}
            <Link href={href(locale, '/checkout')} className={`btn btn-ink mt-4 w-full ${blocked ? 'pointer-events-none opacity-40' : ''}`} aria-disabled={blocked}>{t.checkout}</Link>
          </aside>
        </div>
      )}
    </div>
  );
}
