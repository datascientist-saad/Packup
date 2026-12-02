'use client';

import { FormEvent } from 'react';
import { del, post } from '@/lib/api';
import { useData, PanelState } from '@/lib/use-data';
import { Address } from '@/lib/types';

export default function AddressesPage() {
  const { data, error, loading, reload } = useData<Address[]>('/account/addresses');
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await post('/account/addresses', {
      label: form.get('label'),
      line1: form.get('line1'),
      area: form.get('area'),
      city: form.get('city'),
      isDefault: data?.length === 0,
    });
    event.currentTarget.reset();
    reload();
  }
  return (
    <div>
      <h1 className="text-3xl font-semibold">Addresses</h1>
      <PanelState loading={loading} error={error} empty={false}>
        <ul className="mt-4 space-y-2">
          {data?.map((address) => (
            <li key={address.id} className="flex items-center justify-between rounded-2xl border border-line p-3 text-sm">
              <span>{address.label}: {address.line1}, {address.area}, {address.city}{address.isDefault ? ' · default' : ''}</span>
              <button type="button" className="underline" onClick={() => del(`/account/addresses/${address.id}`).then(reload)}>Remove</button>
            </li>
          ))}
          {data?.length === 0 && <li className="text-muted">No addresses yet.</li>}
        </ul>
      </PanelState>
      <form onSubmit={create} className="mt-6 grid gap-3 md:grid-cols-2">
        <div><label htmlFor="label">Label</label><input id="label" name="label" required /></div>
        <div><label htmlFor="line1">Address</label><input id="line1" name="line1" required /></div>
        <div><label htmlFor="area">Area</label><input id="area" name="area" required /></div>
        <div><label htmlFor="city">City</label><input id="city" name="city" defaultValue="Doha" required /></div>
        <button className="btn btn-ink" type="submit">Add address</button>
      </form>
    </div>
  );
}
