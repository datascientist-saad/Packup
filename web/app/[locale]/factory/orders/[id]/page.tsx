'use client';

import { useParams } from 'next/navigation';
import { formatQAR } from '@/lib/currency';
import { useData, PanelState } from '@/lib/use-data';
import { Order } from '@/lib/types';

export default function FactoryOrder() {
  const id = String(useParams().id);
  const { data, error, loading } = useData<Order>(`/orders/${id}`);
  return (
    <PanelState loading={loading} error={error}>
      {data && (
        <div>
          <h1 className="text-3xl font-semibold">{data.number}</h1>
          <p className="text-sm text-muted">{data.status} · {data.company.name}</p>
          <ul className="mt-4 text-sm">{data.items.map((item) => <li key={item.id}>{item.name} × {item.quantity}</li>)}</ul>
          <p className="mt-3 font-semibold">{formatQAR(data.total)}</p>
          <ul className="mt-4 text-sm">{data.installments.map((row) => <li key={row.id}>{row.reference} · {row.status} · gate {row.gate}</li>)}</ul>
        </div>
      )}
    </PanelState>
  );
}
