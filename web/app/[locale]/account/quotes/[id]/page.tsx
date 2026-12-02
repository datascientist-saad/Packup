'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { get, post } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { href } from '@/lib/i18n';
import { useData, PanelState } from '@/lib/use-data';
import { Address, Locale, Order } from '@/lib/types';

type Quote = {
  id: string;
  reference: string;
  status: string;
  notes: string | null;
  items: Array<{ name: string; quantity: number }>;
  quotations: Array<{
    id: string;
    status: string;
    total: string | null;
    leadTimeDays: number;
    notes: string | null;
    factory: { name: string; city: string; verified: boolean };
    items: Array<{ name: string; quantity: number; unitPrice: string | null; lineTotal: string | null }>;
    terms: { templateName: string; fallbackReason: string | null; lines: Array<{ label: string; amount: string | null; description: string }> } | null;
  }>;
};

export default function QuoteDetail() {
  const params = useParams<{ locale: string; id: string }>();
  const locale: Locale = params.locale === 'ar' ? 'ar' : 'en';
  const router = useRouter();
  const { data, error, loading } = useData<Quote>(`/rfqs/${params.id}`);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    get<Address[]>('/account/addresses').then((rows) => {
      setAddresses(rows);
      if (rows[0]) setAddressId(rows[0].id);
    }).catch(() => undefined);
  }, []);

  async function accept(id: string) {
    setMessage('');
    try {
      const order = await post<Order>(`/quotations/${id}/accept`, { addressId });
      router.push(href(locale, `/order/${order.id}/confirmation`));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not accept.');
    }
  }

  return (
    <PanelState loading={loading} error={error}>
      {data && (
        <div>
          <h1 className="text-3xl font-semibold">{data.reference}</h1>
          <p className="text-sm text-muted">{data.status}</p>
          <ul className="mt-3 text-sm">{data.items.map((item) => <li key={item.name}>{item.name} × {item.quantity}</li>)}</ul>
          {message && <p className="mt-3 text-sm" role="alert">{message}</p>}
          <label className="mt-4 block" htmlFor="address">Deliver to</label>
          <select id="address" value={addressId} onChange={(event) => setAddressId(event.target.value)}>
            {addresses.map((address) => <option key={address.id} value={address.id}>{address.label} — {address.city}</option>)}
          </select>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {data.quotations.map((quote) => (
              <article key={quote.id} className="rounded-3xl border border-line p-4">
                <h2 className="font-semibold">{quote.factory.name}</h2>
                <p className="text-sm text-muted">{quote.factory.city} · {quote.leadTimeDays} days · {quote.status}</p>
                <p className="mt-2 text-2xl font-semibold">{formatQAR(quote.total)}</p>
                <ul className="mt-2 text-sm">{quote.items.map((item) => <li key={item.name}>{item.name}: {formatQAR(item.unitPrice)}</li>)}</ul>
                {quote.notes && <p className="mt-2 text-sm">{quote.notes}</p>}
                {quote.terms && (
                  <div className="mt-3 text-sm">
                    <p className="font-medium">{quote.terms.templateName}</p>
                    {quote.terms.fallbackReason && <p>{quote.terms.fallbackReason}</p>}
                    {quote.terms.lines.map((line) => <p key={line.label}>{line.label}: {formatQAR(line.amount)}</p>)}
                  </div>
                )}
                {quote.status === 'PENDING' && <button className="btn btn-ink mt-4" type="button" disabled={!addressId} onClick={() => accept(quote.id)}>Accept</button>}
              </article>
            ))}
          </div>
          {data.quotations.length === 0 && <p className="mt-6 text-muted">No factory has priced this yet.</p>}
        </div>
      )}
    </PanelState>
  );
}
