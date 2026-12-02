'use client';

import { FormEvent, useState } from 'react';
import { patch, post, del } from '@/lib/api';
import { useData, PanelState } from '@/lib/use-data';

type Settings = { primaryColor: string; inkColor: string; paperColor: string; bankName: string; accountName: string; iban: string };
type Banner = { id: string; title: string; titleAr?: string | null; href?: string | null; active: boolean };

export default function ThemePage() {
  const settings = useData<Settings>('/admin/settings');
  const banners = useData<Banner[]>('/admin/banners');
  const [message, setMessage] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await patch('/admin/settings', Object.fromEntries(form.entries()));
    setMessage('Theme saved. Reload the storefront to see it.');
    settings.reload();
  }
  async function addBanner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await post('/admin/banners', { title: form.get('title'), titleAr: form.get('titleAr'), href: form.get('href') || '/packaging' });
    event.currentTarget.reset();
    banners.reload();
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold">Theme</h1>
      {message && <p className="mt-2 text-sm">{message}</p>}
      <PanelState loading={settings.loading} error={settings.error}>
        {settings.data && (
          <form onSubmit={save} className="mt-4 grid max-w-lg gap-3">
            <label htmlFor="primaryColor">Orange</label>
            <input id="primaryColor" name="primaryColor" defaultValue={settings.data.primaryColor} />
            <label htmlFor="inkColor">Ink</label>
            <input id="inkColor" name="inkColor" defaultValue={settings.data.inkColor} />
            <label htmlFor="paperColor">Paper</label>
            <input id="paperColor" name="paperColor" defaultValue={settings.data.paperColor} />
            <label htmlFor="bankName">Bank</label>
            <input id="bankName" name="bankName" defaultValue={settings.data.bankName} />
            <label htmlFor="accountName">Account name</label>
            <input id="accountName" name="accountName" defaultValue={settings.data.accountName} />
            <label htmlFor="iban">IBAN</label>
            <input id="iban" name="iban" defaultValue={settings.data.iban} />
            <button className="btn btn-ink" type="submit">Save</button>
          </form>
        )}
      </PanelState>
      <h2 className="mt-8 font-semibold">Announcement</h2>
      <ul className="mt-2 space-y-2 text-sm">
        {banners.data?.map((banner) => (
          <li key={banner.id} className="flex justify-between"><span>{banner.title}</span><button type="button" className="underline" onClick={() => del(`/admin/banners/${banner.id}`).then(banners.reload)}>Remove</button></li>
        ))}
      </ul>
      <form onSubmit={addBanner} className="mt-3 grid gap-2">
        <label htmlFor="title">Title</label>
        <input id="title" name="title" required />
        <label htmlFor="titleAr">Arabic title</label>
        <input id="titleAr" name="titleAr" />
        <label htmlFor="href">Link</label>
        <input id="href" name="href" defaultValue="/packaging" />
        <button className="btn btn-line" type="submit">Add</button>
      </form>
    </div>
  );
}
