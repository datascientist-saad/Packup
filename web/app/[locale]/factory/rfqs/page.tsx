'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { href } from '@/lib/i18n';
import { useData, PanelState } from '@/lib/use-data';
import { Locale } from '@/lib/types';

type Row = { id: string; reference: string; status: string; items: Array<{ name: string; quantity: number }>; quotations: Array<{ id: string }> };

export default function FactoryRfqs() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const { data, error, loading } = useData<Row[]>('/rfqs');
  return (
    <div>
      <h1 className="text-3xl font-semibold">Quote requests</h1>
      <div className="mt-4">
        <PanelState loading={loading} error={error} empty={data?.length === 0}>
          <ul className="space-y-2">
            {data?.map((row) => (
              <li key={row.id} className="rounded-2xl border border-line p-3">
                <Link className="font-semibold underline" href={href(locale, `/factory/rfqs/${row.id}`)}>{row.reference}</Link>
                <p className="text-sm text-muted">{row.status} · {row.items.map((item) => item.name).join(', ')}</p>
              </li>
            ))}
          </ul>
        </PanelState>
      </div>
    </div>
  );
}
