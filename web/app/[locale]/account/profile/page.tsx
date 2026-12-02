'use client';

import { FormEvent, useState } from 'react';
import { useAuth } from '@/components/Providers';
import { patch, post } from '@/lib/api';

export default function ProfilePage() {
  const { user, refresh } = useAuth();
  const [message, setMessage] = useState('');
  const [devCode, setDevCode] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await patch('/account/profile', { name: form.get('name') });
    await refresh();
    setMessage('Saved.');
  }
  async function password(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await post('/account/password', { currentPassword: form.get('currentPassword'), newPassword: form.get('newPassword') });
    setMessage('Password updated.');
  }
  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = await post<{ devCode?: string }>('/account/phone/request', { phone: form.get('phone') });
    if (result.devCode) setDevCode(result.devCode);
    setMessage('Code sent.');
  }
  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await post('/account/phone/confirm', { phone: form.get('phone'), code: form.get('code') });
    await refresh();
    setMessage('Phone updated.');
  }

  if (!user) return <p>Sign in to edit your profile.</p>;
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold">Profile</h1>
      {message && <p className="text-sm">{message}</p>}
      <form onSubmit={save} className="max-w-md space-y-3">
        <label htmlFor="name">Name</label>
        <input id="name" name="name" defaultValue={user.name} />
        <button className="btn btn-ink" type="submit">Save</button>
      </form>
      <form onSubmit={password} className="max-w-md space-y-3">
        <label htmlFor="currentPassword">Current password</label>
        <input id="currentPassword" name="currentPassword" type="password" required />
        <label htmlFor="newPassword">New password</label>
        <input id="newPassword" name="newPassword" type="password" minLength={8} required />
        <button className="btn btn-line" type="submit">Change password</button>
      </form>
      <form onSubmit={requestCode} className="max-w-md space-y-3">
        <label htmlFor="phone">New phone</label>
        <input id="phone" name="phone" defaultValue={user.phone || ''} required />
        <button className="btn btn-line" type="submit">Send code</button>
        {devCode && <p className="text-sm">Development code: {devCode}</p>}
      </form>
      <form onSubmit={confirm} className="max-w-md space-y-3">
        <label htmlFor="code">Code</label>
        <input id="code" name="code" required />
        <label htmlFor="phone2">Phone</label>
        <input id="phone2" name="phone" required />
        <button className="btn btn-line" type="submit">Confirm phone</button>
      </form>
    </div>
  );
}
