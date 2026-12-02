'use client';

import { FormEvent, useState } from 'react';
import { del, patch } from '@/lib/api';
import { useData, PanelState } from '@/lib/use-data';

type Session = { id: string; userAgent: string | null; createdAt: string };

export default function SettingsPage() {
  const sessions = useData<Session[]>('/auth/sessions');
  const [message, setMessage] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await patch('/account/preferences', {
      language: form.get('language'),
      orderEmails: form.get('orderEmails') === 'on',
      quoteEmails: form.get('quoteEmails') === 'on',
      paymentEmails: form.get('paymentEmails') === 'on',
    });
    setMessage('Preferences saved.');
  }
  return (
    <div>
      <h1 className="text-3xl font-semibold">Settings</h1>
      {message && <p className="mt-2 text-sm">{message}</p>}
      <form onSubmit={save} className="mt-4 max-w-md space-y-3">
        <label htmlFor="language">Language</label>
        <select id="language" name="language" defaultValue="en"><option value="en">English</option><option value="ar">Arabic</option></select>
        <label className="flex items-center gap-2"><input className="w-auto" type="checkbox" name="orderEmails" defaultChecked /> Order updates</label>
        <label className="flex items-center gap-2"><input className="w-auto" type="checkbox" name="quoteEmails" defaultChecked /> Quote updates</label>
        <label className="flex items-center gap-2"><input className="w-auto" type="checkbox" name="paymentEmails" defaultChecked /> Payment reminders</label>
        <button className="btn btn-ink" type="submit">Save</button>
      </form>
      <h2 className="mt-8 font-semibold">Sessions</h2>
      <PanelState loading={sessions.loading} error={sessions.error} empty={sessions.data?.length === 0}>
        <ul className="mt-2 space-y-2 text-sm">
          {sessions.data?.map((session) => (
            <li key={session.id} className="flex justify-between gap-3">
              <span>{session.userAgent || 'This browser'} · {new Date(session.createdAt).toLocaleString('en-QA')}</span>
              <button type="button" className="underline" onClick={() => del(`/auth/sessions/${session.id}`).then(sessions.reload)}>Revoke</button>
            </li>
          ))}
        </ul>
      </PanelState>
    </div>
  );
}
