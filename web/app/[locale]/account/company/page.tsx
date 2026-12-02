'use client';

import { FormEvent, useState } from 'react';
import { useAuth } from '@/components/Providers';
import { patch } from '@/lib/api';
import { useData, PanelState } from '@/lib/use-data';

export default function CompanyPage() {
  const { user, refresh } = useAuth();
  const team = useData<Array<{ id: string; name: string; email: string }>>('/account/team');
  const [message, setMessage] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await patch('/account/company', { name: form.get('name'), tradeLicence: form.get('tradeLicence'), taxId: form.get('taxId'), city: form.get('city') });
    await refresh();
    setMessage('Company saved.');
  }
  return (
    <div>
      <h1 className="text-3xl font-semibold">Company</h1>
      {message && <p className="mt-2 text-sm">{message}</p>}
      <form onSubmit={save} className="mt-4 max-w-lg space-y-3">
        <label htmlFor="name">Name</label>
        <input id="name" name="name" defaultValue={user?.company?.name || ''} />
        <label htmlFor="tradeLicence">Trade licence</label>
        <input id="tradeLicence" name="tradeLicence" defaultValue={user?.company?.tradeLicence || ''} />
        <label htmlFor="taxId">Tax ID</label>
        <input id="taxId" name="taxId" defaultValue={user?.company?.taxId || ''} />
        <label htmlFor="city">City</label>
        <input id="city" name="city" defaultValue={user?.company?.city || 'Doha'} />
        <button className="btn btn-ink" type="submit">Save</button>
      </form>
      <h2 className="mt-8 font-semibold">Team</h2>
      <PanelState loading={team.loading} error={team.error}>
        <ul className="mt-2 text-sm">{team.data?.map((person) => <li key={person.id}>{person.name} · {person.email}</li>)}</ul>
      </PanelState>
    </div>
  );
}
