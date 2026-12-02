'use client';

import { useData, PanelState } from '@/lib/use-data';

export default function AdminHome() {
  const { data, error, loading } = useData<{ companies: number; factories: number; orders: number; proofs: number }>('/admin/summary');
  return (
    <PanelState loading={loading} error={error}>
      {data && (
        <div>
          <h1 className="text-3xl font-semibold">Admin</h1>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            {Object.entries(data).map(([key, value]) => (
              <div key={key} className="rounded-2xl border border-line p-4"><p className="text-sm capitalize text-muted">{key}</p><p className="text-2xl font-semibold">{value}</p></div>
            ))}
          </div>
        </div>
      )}
    </PanelState>
  );
}
