'use client';

import { FormEvent, useState } from 'react';
import { post } from '@/lib/api';
import { fileUrl } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { useData, PanelState } from '@/lib/use-data';
import { Installment } from '@/lib/types';

export default function InvoicesPage() {
  const { data, error, loading, reload } = useData<Installment[]>('/installments');
  const [message, setMessage] = useState('');
  const overdue = data?.filter((row) => row.status === 'OVERDUE') || [];

  async function upload(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await post(`/installments/${id}/proof`, form);
      setMessage('Receipt uploaded. An admin will confirm it.');
      reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Upload failed.');
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold">Invoices</h1>
      {overdue.length > 0 && (
        <p className="mt-4 rounded-2xl bg-[#F8E7DC] p-4" role="alert">
          You are blocked from ordering until {overdue.map((row) => row.reference).join(', ')} is paid.
        </p>
      )}
      {message && <p className="mt-3 text-sm">{message}</p>}
      <div className="mt-4">
        <PanelState loading={loading} error={error} empty={data?.length === 0}>
          <ul className="space-y-3">
            {data?.map((row) => (
              <li key={row.id} className="rounded-2xl border border-line p-4 text-sm">
                <p className="font-semibold">{row.reference} · {formatQAR(row.amount)}</p>
                <p className="text-muted">{row.status} · {row.description}{row.dueDate ? ` · ${new Date(row.dueDate).toLocaleDateString('en-QA')}` : ''}</p>
                {row.order && <p>{row.order.number}</p>}
                {row.rejectionReason && <p>Rejected: {row.rejectionReason}</p>}
                {row.proofUrl && <a className="underline" href={fileUrl(row.proofUrl)} target="_blank" rel="noreferrer">View receipt</a>}
                {row.status !== 'PAID' && (
                  <form className="mt-2 flex items-center gap-2" onSubmit={(event) => upload(event, row.id)}>
                    <label className="sr-only" htmlFor={`file-${row.id}`}>Receipt</label>
                    <input id={`file-${row.id}`} name="file" type="file" accept="image/*,.pdf" required className="text-sm" />
                    <button className="btn btn-line" type="submit">Upload proof</button>
                  </form>
                )}
                <button type="button" className="mt-2 text-sm underline" onClick={() => window.print()}>Print</button>
              </li>
            ))}
          </ul>
        </PanelState>
      </div>
    </div>
  );
}
