'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { get } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { href } from '@/lib/i18n';
import { Locale, Order } from '@/lib/types';

export default function ConfirmationPage() {
  const params = useParams<{ locale: string; id: string }>();
  const locale: Locale = params.locale === 'ar' ? 'ar' : 'en';
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [siblings, setSiblings] = useState<string[]>([]);
  const [bank, setBank] = useState<{ bankName: string; accountName: string; iban: string } | null>(null);

  useEffect(() => {
    setSiblings(JSON.parse(sessionStorage.getItem('pc_last_orders') || '[]'));
    get<Order>(`/orders/${params.id}`).then(setOrder).catch((err: Error) => setError(err.message));
    get<typeof bank>('/settings/public').then(setBank).catch(() => undefined);
  }, [params.id]);

  if (error) return <p className="container-page py-10" role="alert">{error}</p>;
  if (!order) return <div className="container-page py-10"><div className="skel h-40" /></div>;
  const due = order.installments.find((row) => row.status === 'DUE') || order.installments[0];
  return (
    <div className="container-page max-w-3xl py-12">
      <p className="text-sm font-semibold text-orange">Order placed</p>
      <h1 className="mt-2 text-4xl font-semibold">{order.number}</h1>
      <p className="mt-3 text-muted">Transfer the first amount and quote the reference on the payment. The factory starts once the gated installment is confirmed.</p>
      {siblings.length > 1 && <p className="mt-2 text-sm">This checkout created {siblings.join(', ')} — one order per factory.</p>}
      {due && (
        <div className="mt-6 rounded-3xl border border-line bg-card p-5">
          <p className="text-sm text-muted">Due now</p>
          <p className="text-3xl font-semibold">{formatQAR(due.amount)}</p>
          <p className="mt-2 font-medium">{due.reference}</p>
          <button type="button" className="mt-3 text-sm underline" onClick={() => navigator.clipboard.writeText(due.reference)}>Copy reference</button>
          {bank && <p className="mt-4 text-sm">{bank.bankName}<br />{bank.accountName}<br />{bank.iban}</p>}
        </div>
      )}
      {order.termsFallbackReason && <p className="mt-4 text-sm">{order.termsFallbackReason}</p>}
      <Link className="btn btn-ink mt-6" href={href(locale, `/account/orders/${order.id}`)}>View order</Link>
    </div>
  );
}
