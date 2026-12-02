'use client';

import { useParams } from 'next/navigation';
import { post } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { useData, PanelState } from '@/lib/use-data';
import { Order } from '@/lib/types';

const STEPS = ['QUOTATION', 'ACCEPTED', 'PAYMENT', 'PRODUCTION', 'READY', 'DELIVERED', 'COMPLETED'];

export default function OrderDetailPage() {
  const id = useParams().id as string;
  const { data, error, loading, reload } = useData<Order>(`/orders/${id}`);
  return (
    <PanelState loading={loading} error={error}>
      {data && (
        <div>
          <h1 className="text-3xl font-semibold">{data.number}</h1>
          <ol className="mt-4 flex flex-wrap gap-2 text-xs">
            {STEPS.map((step) => {
              const current = STEPS.indexOf(data.status);
              const index = STEPS.indexOf(step);
              return <li key={step} className={`rounded-full px-3 py-1 ${index <= current && data.status !== 'CANCELLED' ? 'bg-ink text-white' : 'bg-white'}`}>{step}</li>;
            })}
          </ol>
          {data.status === 'CANCELLED' && <p className="mt-3">Cancelled</p>}
          {data.termsFallbackReason && <p className="mt-3 text-sm">{data.termsFallbackReason}</p>}
          <ul className="mt-4 space-y-1 text-sm">
            {data.items.map((item) => <li key={item.id}>{item.name} × {item.quantity} · {formatQAR(item.lineTotal)}</li>)}
          </ul>
          <p className="mt-3 font-semibold">{formatQAR(data.total)}</p>
          <h2 className="mt-6 font-semibold">Payment schedule</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {data.installments.map((row) => <li key={row.id}>{row.reference} · {formatQAR(row.amount)} · {row.status} · {row.description}</li>)}
          </ul>
          <p className="mt-4 text-sm text-muted">{data.address?.line1} {data.address?.area} {data.address?.city}</p>
          <div className="mt-4 flex gap-2">
            {data.status === 'DELIVERED' && <button className="btn btn-ink" type="button" onClick={() => post(`/orders/${id}/confirm-receipt`).then(reload)}>Confirm receipt</button>}
            <button className="btn btn-line" type="button" onClick={() => post(`/orders/${id}/reorder`)}>Reorder</button>
          </div>
        </div>
      )}
    </PanelState>
  );
}
