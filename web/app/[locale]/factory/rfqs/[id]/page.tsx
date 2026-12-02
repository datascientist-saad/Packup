'use client';

import { useParams } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { post } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { useData, PanelState } from '@/lib/use-data';

type Detail = {
  id: string;
  reference: string;
  notes: string | null;
  items: Array<{ id: string; name: string; quantity: number }>;
  quotations: Array<{ id: string; total: string | null; status: string; notes: string | null }>;
};

export default function FactoryRfq() {
  const id = String(useParams().id);
  const { data, error, loading, reload } = useData<Detail>(`/rfqs/${id}`);
  const [message, setMessage] = useState('');

  async function quote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    const form = new FormData(event.currentTarget);
    try {
      await post(`/rfqs/${id}/quote`, {
        leadTimeDays: Number(form.get('leadTimeDays')),
        notes: form.get('notes'),
        items: data.items.map((item) => ({ rfqItemId: item.id, unitPrice: String(form.get(`price-${item.id}`)) })),
      });
      setMessage('Quote sent. The buyer can compare it with other factories. You cannot see their prices.');
      reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not send.');
    }
  }

  return (
    <PanelState loading={loading} error={error}>
      {data && (
        <div>
          <h1 className="text-3xl font-semibold">{data.reference}</h1>
          {data.notes && <p className="mt-2 text-sm">{data.notes}</p>}
          {message && <p className="mt-3 text-sm">{message}</p>}
          {data.quotations.length > 0 ? (
            <p className="mt-4">Your quote: {formatQAR(data.quotations[0].total)} · {data.quotations[0].status}</p>
          ) : (
            <form onSubmit={quote} className="mt-4 space-y-3">
              {data.items.map((item) => (
                <div key={item.id}>
                  <label htmlFor={`price-${item.id}`}>{item.name} × {item.quantity} — unit price QAR</label>
                  <input id={`price-${item.id}`} name={`price-${item.id}`} required inputMode="decimal" />
                </div>
              ))}
              <label htmlFor="leadTimeDays">Lead time (days)</label>
              <input id="leadTimeDays" name="leadTimeDays" type="number" min={1} defaultValue={7} />
              <label htmlFor="notes">Notes</label>
              <textarea id="notes" name="notes" rows={3} />
              <button className="btn btn-ink" type="submit">Send quote</button>
            </form>
          )}
        </div>
      )}
    </PanelState>
  );
}
