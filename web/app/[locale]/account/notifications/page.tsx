'use client';

import { useParams, useRouter } from 'next/navigation';
import { post } from '@/lib/api';
import { href } from '@/lib/i18n';
import { useData, PanelState } from '@/lib/use-data';
import { Locale } from '@/lib/types';

type Note = { id: string; title: string; body: string; link: string | null; read: boolean };

export default function NotificationsPage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const router = useRouter();
  const { data, error, loading, reload } = useData<Note[]>('/account/notifications');
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-semibold">Notifications</h1>
        <button type="button" className="text-sm underline" onClick={() => post('/account/notifications/read-all').then(reload)}>Mark all read</button>
      </div>
      <div className="mt-4">
        <PanelState loading={loading} error={error} empty={data?.length === 0}>
          <ul className="space-y-2">
            {data?.map((note) => (
              <li key={note.id} className="rounded-2xl border border-line p-3">
                <button type="button" className="text-start" onClick={() => post(`/account/notifications/${note.id}/read`, { read: !note.read }).then(() => note.link && router.push(href(locale, note.link)))}>
                  <span className="font-semibold">{note.title}</span>
                  <span className="mt-1 block text-sm text-muted">{note.body}</span>
                  <span className="text-xs">{note.read ? 'Read' : 'Unread'}</span>
                </button>
              </li>
            ))}
          </ul>
        </PanelState>
      </div>
    </div>
  );
}
