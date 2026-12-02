'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '@/components/Providers';
import { get, post } from '@/lib/api';
import { href } from '@/lib/i18n';
import { Locale, Product } from '@/lib/types';

type Line = { productId?: string; name: string; quantity: number; notes: string };

export default function RequestQuotePage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const params = useSearchParams();
  const { user, ready } = useAuth();
  const [lines, setLines] = useState<Line[]>([{ name: '', quantity: 100, notes: '' }]);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const slug = params.get('product');
    const qty = Number(params.get('qty') || 0);
    if (!slug) return;
    get<Product>(`/products/${slug}`).then((product) => {
      setLines([{ productId: product.id, name: product.name, quantity: qty || product.moq, notes: '' }]);
    }).catch(() => undefined);
  }, [params]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const rfq = await post<{ id: string; reference: string }>('/rfqs', {
        notes: form.get('notes'),
        requiredBy: form.get('requiredBy') || undefined,
        items: lines.filter((line) => line.name && line.quantity > 0),
      });
      setDone(rfq.reference);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the request.');
    }
  }

  if (ready && !user) {
    return (
      <div className="container-page py-16">
        <h1 className="text-4xl font-semibold">Request a quote</h1>
        <p className="mt-3 max-w-lg text-muted">Sign in with a company account. The quantities you entered stay in the link.</p>
        <Link className="btn btn-ink mt-6" href={href(locale, `/login?next=/request-quote${params.toString() ? `?${params.toString()}` : ''}`)}>Sign in</Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="container-page max-w-xl py-16">
        <h1 className="text-4xl font-semibold">{done}</h1>
        <p className="mt-3 text-muted">Factories that make these products can price the request. Watch for it under Quotes.</p>
        <Link className="btn btn-ink mt-6" href={href(locale, '/account/quotes')}>View quotes</Link>
      </div>
    );
  }

  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-4xl font-semibold">Request a quote</h1>
      <p className="mt-2 text-muted">Several products can sit on one request. Factories reply with price and lead time.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        {lines.map((line, index) => (
          <div key={index} className="grid gap-3 rounded-2xl border border-line p-4 md:grid-cols-[1fr_140px]">
            <div>
              <label htmlFor={`name-${index}`}>Item</label>
              <input id={`name-${index}`} value={line.name} onChange={(event) => setLines((rows) => rows.map((row, i) => i === index ? { ...row, name: event.target.value } : row))} required />
            </div>
            <div>
              <label htmlFor={`qty-${index}`}>Quantity</label>
              <input id={`qty-${index}`} type="number" min={1} value={line.quantity} onChange={(event) => setLines((rows) => rows.map((row, i) => i === index ? { ...row, quantity: Number(event.target.value) } : row))} />
            </div>
          </div>
        ))}
        <button type="button" className="text-sm font-semibold underline" onClick={() => setLines((rows) => [...rows, { name: '', quantity: 100, notes: '' }])}>Add a line</button>
        <label htmlFor="requiredBy">Required by</label>
        <input id="requiredBy" name="requiredBy" type="date" />
        <label htmlFor="notes">Notes</label>
        <textarea id="notes" name="notes" rows={4} />
        {error && <p role="alert" className="text-sm text-[#8A3B12]">{error}</p>}
        <button className="btn btn-ink" type="submit">Send request</button>
      </form>
    </div>
  );
}
