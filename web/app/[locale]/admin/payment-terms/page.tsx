'use client';

import { FormEvent, useState } from 'react';
import { post } from '@/lib/api';
import { useData, PanelState } from '@/lib/use-data';

type Line = { label: string; percentage: number; trigger: string; days: number; gate: string };
type Template = { id: string; name: string; deferred: boolean; isDefault: boolean; lines: Line[]; _count?: { companies: number } };
type Company = { id: string; name: string; creditLimit: string; paymentTermsTemplate: { name: string } | null };

const empty: Line = { label: 'On order', percentage: 100, trigger: 'ON_ORDER', days: 0, gate: 'NONE' };
const triggers = ['ON_ORDER', 'DAYS_AFTER_ORDER', 'ON_READY', 'DAYS_AFTER_READY', 'ON_DELIVERY', 'DAYS_AFTER_DELIVERY'];
const gates = ['NONE', 'PRODUCTION', 'DISPATCH'];

export default function PaymentTermsPage() {
  const templates = useData<Template[]>('/admin/payment-terms');
  const companies = useData<Company[]>('/admin/companies');
  const [lines, setLines] = useState<Line[]>([{ ...empty }]);
  const [message, setMessage] = useState('');
  const sum = lines.reduce((total, line) => total + Number(line.percentage || 0), 0);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await post('/admin/payment-terms', {
        name: form.get('name'),
        deferred: form.get('deferred') === 'on',
        isDefault: form.get('isDefault') === 'on',
        lines,
      });
      setMessage('Template saved.');
      templates.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const templateId = String(form.get('templateId'));
    try {
      await post(`/admin/payment-terms/${templateId}/assign`, { companyId: form.get('companyId'), creditLimit: form.get('creditLimit') });
      setMessage('Assigned.');
      companies.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not assign.');
    }
  }

  return (
    <div>
      <h1 className="text-3xl font-semibold">Payment terms</h1>
      {message && <p className="mt-2 text-sm">{message}</p>}
      <PanelState loading={templates.loading} error={templates.error}>
        <ul className="mt-4 space-y-3">
          {templates.data?.map((template) => (
            <li key={template.id} className="rounded-2xl border border-line p-4 text-sm">
              <p className="font-semibold">{template.name}{template.isDefault ? ' · default' : ''}{template.deferred ? ' · deferred' : ''}</p>
              <p className="text-muted">{template._count?.companies || 0} companies</p>
              {template.lines.map((line) => <p key={line.label}>{line.percentage}% {line.label} · {line.trigger} · gate {line.gate}</p>)}
            </li>
          ))}
        </ul>
      </PanelState>
      <form onSubmit={create} className="mt-8 space-y-3 rounded-3xl border border-line p-4">
        <h2 className="font-semibold">New template</h2>
        <label htmlFor="name">Name</label>
        <input id="name" name="name" required />
        <label className="flex gap-2"><input className="w-auto" type="checkbox" name="deferred" /> Deferred (factory must opt in)</label>
        <label className="flex gap-2"><input className="w-auto" type="checkbox" name="isDefault" /> Default for new buyers</label>
        {lines.map((line, index) => (
          <div key={index} className="grid gap-2 md:grid-cols-5">
            <input aria-label="Label" value={line.label} onChange={(event) => setLines((rows) => rows.map((row, i) => i === index ? { ...row, label: event.target.value } : row))} />
            <input aria-label="Percentage" type="number" value={line.percentage} onChange={(event) => setLines((rows) => rows.map((row, i) => i === index ? { ...row, percentage: Number(event.target.value) } : row))} />
            <select aria-label="Trigger" value={line.trigger} onChange={(event) => setLines((rows) => rows.map((row, i) => i === index ? { ...row, trigger: event.target.value } : row))}>{triggers.map((item) => <option key={item}>{item}</option>)}</select>
            <input aria-label="Days" type="number" value={line.days} onChange={(event) => setLines((rows) => rows.map((row, i) => i === index ? { ...row, days: Number(event.target.value) } : row))} />
            <select aria-label="Gate" value={line.gate} onChange={(event) => setLines((rows) => rows.map((row, i) => i === index ? { ...row, gate: event.target.value } : row))}>{gates.map((item) => <option key={item}>{item}</option>)}</select>
          </div>
        ))}
        <p className={sum === 100 ? 'text-sm' : 'text-sm text-[#8A3B12]'}>Percentages sum to {sum}. They must sum to 100.</p>
        <button type="button" className="text-sm underline" onClick={() => setLines((rows) => [...rows, { ...empty, percentage: 0 }])}>Add line</button>
        <button className="btn btn-ink" type="submit" disabled={sum !== 100}>Save template</button>
      </form>
      <form onSubmit={assign} className="mt-8 space-y-3">
        <h2 className="font-semibold">Assign to a company</h2>
        <label htmlFor="templateId">Template</label>
        <select id="templateId" name="templateId">{templates.data?.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select>
        <label htmlFor="companyId">Company</label>
        <select id="companyId" name="companyId">{companies.data?.map((company) => <option key={company.id} value={company.id}>{company.name} · {company.paymentTermsTemplate?.name || 'none'}</option>)}</select>
        <label htmlFor="creditLimit">Credit limit (QAR)</label>
        <input id="creditLimit" name="creditLimit" defaultValue="0" />
        <button className="btn btn-line" type="submit">Assign</button>
      </form>
    </div>
  );
}
