'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { post } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { href } from '@/lib/i18n';
import { useData, PanelState } from '@/lib/use-data';
import { Locale, Order } from '@/lib/types';

const nextStatus: Record<string, string | undefined> = {
  ACCEPTED: 'PAYMENT',
  PAYMENT: 'PRODUCTION',
  PRODUCTION: 'READY',
  READY: 'DELIVERED',
};

export default function FactoryOrders() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const { data, error, loading, reload } = useData<Order[]>('/orders');
  return (
    <div>
      <h1 className="text-3xl font-semibold">Orders</h1>
      <div className="mt-4">
        <PanelState loading={loading} error={error} empty={data?.length === 0}>
          <ul className="space-y-3">
            {data?.map((order) => (
              <li key={order.id} className="rounded-2xl border border-line p-4">
                <Link className="font-semibold underline" href={href(locale, `/factory/orders/${order.id}`)}>{order.number}</Link>
                <p className="text-sm">{order.company.name} · {order.status} · {formatQAR(order.total)}</p>
                {nextStatus[order.status] && (
                  <button className="btn btn-ink mt-3" type="button" onClick={() => post(`/orders/${order.id}/status`, { status: nextStatus[order.status] }).then(reload)}>
                    Move to {nextStatus[order.status]}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </PanelState>
      </div>
    </div>
  );
}
