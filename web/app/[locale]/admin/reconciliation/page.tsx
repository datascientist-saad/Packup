'use client';

import { useState } from 'react';
import { fileUrl, post } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { useData, PanelState } from '@/lib/use-data';
import { Installment } from '@/lib/types';

export default function ReconciliationPage() {
  const { data, error, loading, reload } = useData<Installment[]>('/admin/reconciliation');
  const [reason, setReason] = useState('');
  return (
    <div>
      <h1 className="text-3xl font-semibold">Reconciliation</h1>
      <p className="mt-2 text-sm text-muted">Transfers waiting for a yes or a reason.</p>
      <div className="mt-4">
        <PanelState loading={loading} error={error} empty={data?.length === 0}>
          <ul className="space-y-4">
            {data?.map((row) => (
              <li key={row.id} className="rounded-2xl border border-line p-4">
                <p className="font-semibold">{row.reference} · {formatQAR(row.amount)}</p>
                <p className="text-sm text-muted">{row.company} · {row.order?.number}</p>
                {row.proofUrl ? (
                  row.proofUrl.match(/pdf$/) ? <a className="mt-2 inline-block underline" href={fileUrl(row.proofUrl)}>Open receipt</a> : <img src={fileUrl(row.proofUrl)} alt="Transfer receipt" className="mt-3 max-h-64 rounded-xl" />
                ) : <p className="mt-2 text-sm">No file was attached.</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn btn-ink" type="button" onClick={() => post(`/admin/installments/${row.id}/confirm`).then(reload)}>Confirm</button>
                  <input aria-label="Rejection reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason" />
                  <button className="btn btn-line" type="button" onClick={() => post(`/admin/installments/${row.id}/reject`, { reason }).then(reload)}>Reject</button>
                </div>
              </li>
            ))}
          </ul>
        </PanelState>
      </div>
    </div>
  );
}
