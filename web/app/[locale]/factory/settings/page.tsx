'use client';

import { FormEvent, useState } from 'react';
import { patch } from '@/lib/api';
import { useData, PanelState } from '@/lib/use-data';

type Settings = {
  acceptsDeferredPayment: boolean;
  maxDeferredExposure: string;
  acceptsDirectPurchase: boolean;
  description: string;
  capabilities: string;
};

export default function FactorySettings() {
  const { data, error, loading, reload } = useData<Settings>('/factory/settings');
  const [message, setMessage] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await patch('/factory/settings', {
      acceptsDeferredPayment: form.get('acceptsDeferredPayment') === 'on',
      maxDeferredExposure: form.get('maxDeferredExposure'),
      acceptsDirectPurchase: form.get('acceptsDirectPurchase') === 'on',
      description: form.get('description'),
      capabilities: form.get('capabilities'),
    });
    setMessage('Saved.');
    reload();
  }
  return (
    <PanelState loading={loading} error={error}>
      {data && (
        <form onSubmit={save} className="max-w-xl space-y-3">
          <h1 className="text-3xl font-semibold">Deferred payment</h1>
          <p className="text-sm text-muted">If you opt in, buyers on deferred terms can place an order and pay part of it later. You carry that credit, up to the cap. Past the cap, their order falls back to pay-in-full and they are told why.</p>
          <label className="flex gap-2"><input className="w-auto" type="checkbox" name="acceptsDeferredPayment" defaultChecked={data.acceptsDeferredPayment} /> Accept deferred payment</label>
          <label htmlFor="maxDeferredExposure">Exposure cap (QAR)</label>
          <input id="maxDeferredExposure" name="maxDeferredExposure" defaultValue={data.maxDeferredExposure} />
          <label className="flex gap-2"><input className="w-auto" type="checkbox" name="acceptsDirectPurchase" defaultChecked={data.acceptsDirectPurchase} /> Accept direct purchase</label>
          <label htmlFor="description">Description</label>
          <textarea id="description" name="description" rows={4} defaultValue={data.description} />
          <label htmlFor="capabilities">Capabilities</label>
          <input id="capabilities" name="capabilities" defaultValue={data.capabilities} />
          {message && <p className="text-sm">{message}</p>}
          <button className="btn btn-ink" type="submit">Save</button>
        </form>
      )}
    </PanelState>
  );
}
