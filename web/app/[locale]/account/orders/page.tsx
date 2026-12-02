'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { formatQAR } from '@/lib/currency';
import { href } from '@/lib/i18n';
import { useData, PanelState } from '@/lib/use-data';
import { Locale, Order } from '@/lib/types';

export default function OrdersPage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const query = new URLSearchParams();
  if (status) query.set('status', status);
  if (q) query.set('q', q);
  const { data, error, loading, reload } = useData<Order[]>(`/orders?${query.toString()}`);
  return (
    <div>
      <h1 className="text-3xl font-semibold">Orders</h1>
      <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); reload(); }}>
        <label className="sr-only" htmlFor="q">Search</label>
        <input id="q" value={q} onChange={(event) => setQ(event.target.value)} placeholder="PU-10001" />
        <select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All</option>
          {['QUOTATION','ACCEPTED','PAYMENT','PRODUCTION','READY','DELIVERED','COMPLETED','CANCELLED'].map((item) => <option key={item}>{item}</option>)}
        </select>
        <button className="btn btn-ink" type="submit">Filter</button>
      </form>
      <div className="mt-4">
        <PanelState loading={loading} error={error} empty={data?.length === 0}>
          <ul className="space-y-2">
            {data?.map((order) => (
              <li key={order.id} className="rounded-2xl border border-line p-3">
                <Link className="font-semibold underline" href={href(locale, `/account/orders/${order.id}`)}>{order.number}</Link>
                <p className="text-sm text-muted">{order.factory.name} · {order.status} · {formatQAR(order.total)}</p>
              </li>
            ))}
          </ul>
        </PanelState>
      </div>
    </div>
  );
}
