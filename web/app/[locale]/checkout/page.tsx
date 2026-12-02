'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '@/components/Providers';
import { get, post } from '@/lib/api';
import { formatQAR } from '@/lib/currency';
import { copy, href } from '@/lib/i18n';
import { Address, Locale, Order } from '@/lib/types';

type Preview = {
  blocked: boolean;
  blockReason: string | null;
  blockingInvoices: Array<{ reference: string; amount: string | null; dueDate: string | null }>;
  issues: Array<{ name: string; reason: string | null }>;
  factories: Array<{
    factory: { name: string; city: string };
    leadTimeDays: number;
    subtotal: string | null;
    items: Array<{ name: string; quantity: number; lineTotal: string | null }>;
    terms: { templateName: string; fallbackReason: string | null; lines: Array<{ label: string; amount: string | null; description: string; gate: string }> };
  }>;
  total: string | null;
  bank: { bankName: string; accountName: string; iban: string };
};

export default function CheckoutPage() {
  const locale = (useParams().locale as Locale) === 'ar' ? 'ar' : 'en';
  const t = copy(locale);
  const { user, ready } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressId, setAddressId] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [accept, setAccept] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!ready) return;
    if (!user) return;
    if (user.role !== 'BUYER') {
      setError('Orders are placed from a buyer account.');
      setLoading(false);
      return;
    }
    get<Address[]>('/account/addresses')
      .then((rows) => {
        setAddresses(rows);
        const preferred = rows.find((row) => row.isDefault) || rows[0];
        if (preferred) setAddressId(preferred.id);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [ready, user]);

  useEffect(() => {
    if (!user || user.role !== 'BUYER') return;
    get<Preview>('/checkout/preview').then(setPreview).catch((err: Error) => setError(err.message));
  }, [user]);

  async function addAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const created = await post<Address>('/account/addresses', {
      label: form.get('label'),
      line1: form.get('line1'),
      area: form.get('area'),
      city: form.get('city'),
      phone: form.get('phone'),
      isDefault: addresses.length === 0,
    });
    setAddresses((rows) => [...rows, created]);
    setAddressId(created.id);
    event.currentTarget.reset();
  }

  async function place() {
    setError('');
    try {
      const result = await post<{ orders: Order[] }>('/checkout', { addressId, acceptTerms: accept });
      sessionStorage.setItem('pc_last_orders', JSON.stringify(result.orders.map((order) => order.number)));
      router.push(href(locale, `/order/${result.orders[0].id}/confirmation`));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place the order.');
    }
  }

  if (!ready || loading) return <div className="container-page py-10"><div className="skel h-40" /></div>;
  if (!user) {
    return (
      <div className="container-page py-16">
        <h1 className="text-3xl font-semibold">{t.checkout}</h1>
        <p className="mt-3 max-w-lg text-muted">Guest checkout is not available. B2B orders need a company. Your cart stays here.</p>
        <Link className="btn btn-ink mt-6" href={href(locale, '/login?next=/checkout')}>{t.signInToOrder}</Link>
      </div>
    );
  }

  const steps = [t.delivery, t.terms, t.review];
  return (
    <div className="container-page py-10">
      <h1 className="text-4xl font-semibold">{t.checkout}</h1>
      <ol className="mt-4 flex gap-4 text-sm">
        {steps.map((label, index) => (
          <li key={label} className={index === step ? 'font-semibold' : 'text-muted'}>{index + 1}. {label}</li>
        ))}
      </ol>
      {preview?.blocked && (
        <div className="mt-6 rounded-2xl bg-[#F8E7DC] p-4" role="alert">
          <p className="font-semibold">{t.blocked}</p>
          <p>{preview.blockReason}</p>
          <ul className="mt-2 text-sm">
            {preview.blockingInvoices.map((row) => (
              <li key={row.reference}>{row.reference} · {formatQAR(row.amount)}</li>
            ))}
          </ul>
        </div>
      )}
      {error && <p className="mt-4 text-sm text-[#8A3B12]" role="alert">{error}</p>}
      {step === 0 && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="space-y-2">
            {addresses.length === 0 && <p className="text-muted">Add a delivery address to continue.</p>}
            {addresses.map((address) => (
              <label key={address.id} className="flex items-start gap-3 rounded-2xl border border-line bg-card p-3">
                <input type="radio" name="address" className="mt-1 w-auto" checked={addressId === address.id} onChange={() => setAddressId(address.id)} />
                <span><span className="font-semibold">{address.label}</span><br />{address.line1}, {address.area}, {address.city}</span>
              </label>
            ))}
          </div>
          <form onSubmit={addAddress} className="space-y-3 rounded-2xl border border-line p-4">
            <label htmlFor="label">Label</label>
            <input id="label" name="label" required placeholder="Warehouse" />
            <label htmlFor="line1">Address</label>
            <input id="line1" name="line1" required />
            <label htmlFor="area">Area</label>
            <input id="area" name="area" required />
            <label htmlFor="city">City</label>
            <input id="city" name="city" required defaultValue="Doha" />
            <label htmlFor="phone">Phone</label>
            <input id="phone" name="phone" />
            <button className="btn btn-line" type="submit">Save address</button>
          </form>
          <button className="btn btn-ink" type="button" disabled={!addressId} onClick={() => setStep(1)}>Continue</button>
        </div>
      )}
      {step === 1 && preview && (
        <div className="mt-6 space-y-4">
          {preview.factories.map((group) => (
            <section key={group.factory.name} className="rounded-3xl border border-line bg-card p-5">
              <h2 className="font-semibold">{group.factory.name}</h2>
              <p className="text-sm">{group.terms.templateName}</p>
              {group.terms.fallbackReason && <p className="mt-2 text-sm text-[#8A3B12]">{group.terms.fallbackReason}</p>}
              <ul className="mt-3 space-y-2 text-sm">
                {group.terms.lines.map((line) => (
                  <li key={line.label} className="flex justify-between gap-4"><span>{line.label} — {line.description}</span><span>{formatQAR(line.amount)}</span></li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted">{preview.bank.bankName} · {preview.bank.accountName}<br />{preview.bank.iban}</p>
            </section>
          ))}
          <button className="btn btn-ink" type="button" onClick={() => setStep(2)}>Continue</button>
        </div>
      )}
      {step === 2 && preview && (
        <div className="mt-6 space-y-4">
          {preview.issues.length > 0 && <p className="text-sm text-[#8A3B12]">{preview.issues.map((issue) => `${issue.name}: ${issue.reason}`).join(' ')}</p>}
          {preview.factories.map((group) => (
            <section key={group.factory.name} className="rounded-3xl border border-line p-5">
              <h2 className="font-semibold">{group.factory.name} · {group.leadTimeDays} {t.days}</h2>
              {group.items.map((item) => (
                <p key={item.name} className="text-sm">{item.name} × {item.quantity} · {formatQAR(item.lineTotal)}</p>
              ))}
              <p className="mt-2 font-semibold">{formatQAR(group.subtotal)}</p>
            </section>
          ))}
          <p className="text-xl font-semibold">{formatQAR(preview.total)}</p>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 w-auto" checked={accept} onChange={(event) => setAccept(event.target.checked)} />
            <span>{t.accept}</span>
          </label>
          <button className="btn btn-ink" type="button" disabled={!accept || preview.blocked || preview.issues.length > 0 || !addressId} onClick={place}>{t.place}</button>
        </div>
      )}
    </div>
  );
}
