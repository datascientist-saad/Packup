'use client';

import { useCallback, useEffect, useState } from 'react';
import { get } from './api';

export function useData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));

  const reload = useCallback(() => {
    if (!path) return;
    setLoading(true);
    setError(null);
    get<T>(path)
      .then(setData)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [path]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}

export function PanelState({ loading, error, empty, children }: { loading: boolean; error: string | null; empty?: boolean; children: React.ReactNode }) {
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="skel h-8 w-40" />
        <div className="skel h-24 w-full" />
        <div className="skel h-24 w-full" />
      </div>
    );
  }
  if (error) return <p className="rounded-2xl bg-[#F8E7DC] px-4 py-3" role="alert">{error}</p>;
  if (empty) return <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-muted">Nothing here yet.</p>;
  return <>{children}</>;
}
