'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatQAR } from '@/lib/currency';
import { href } from '@/lib/i18n';
import { useData, PanelState } from '@/lib/use-data';
import { Locale } from '@/lib/types';

type Overview = {
  openOrders: number;
  pendingQuotes: number;
  amountsDue: string;
  recentOrders: Array<{ id: string; number: string; status: string; total: string; factory: string }>;
  recentNotifications: Array<{ id: string; title: string; body: string; link: string | null }>;
};

export default function AccountHome() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const { data, error, loading } = useData<Overview>('/account/overview');
  return (
    <PanelState loading={loading} error={error}>
      {data && (
        <div>
          <h1 className="text-3xl font-semibold">Overview</h1>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-line p-4"><p className="text-sm text-muted">Open orders</p><p className="text-2xl font-semibold">{data.openOrders}</p></div>
            <div className="rounded-2xl border border-line p-4"><p className="text-sm text-muted">Pending quotes</p><p className="text-2xl font-semibold">{data.pendingQuotes}</p></div>
            <div className="rounded-2xl border border-line p-4"><p className="text-sm text-muted">Amounts due</p><p className="text-2xl font-semibold">{formatQAR(data.amountsDue)}</p></div>
          </div>
          <ul className="mt-6 space-y-2">
            {data.recentOrders.map((order) => (
              <li key={order.id}><Link className="underline" href={href(locale, `/account/orders/${order.id}`)}>{order.number}</Link> · {order.status} · {formatQAR(order.total)}</li>
            ))}
            {data.recentOrders.length === 0 && <li className="text-muted">No orders yet.</li>}
          </ul>
        </div>
      )}
    </PanelState>
  );
}
