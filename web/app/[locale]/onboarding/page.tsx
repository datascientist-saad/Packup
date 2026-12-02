'use client';

import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '@/components/Providers';
import { get, post } from '@/lib/api';
import { href } from '@/lib/i18n';
import { homeFor, storeSession } from '@/lib/session';
import { Category, Locale, SessionUser } from '@/lib/types';

type RoleChoice = 'BUYER' | 'FACTORY';

const copy = {
  en: {
    buyer: 'I buy packaging',
    buyerBody: 'Order boxes, bags and cups for your kitchens and shops.',
    factory: 'I supply packaging',
    factoryBody: 'Register your factory and list what buyers can order.',
    who: 'How will you use PackUp?',
    company: 'Your company',
    factoryName: 'Your factory',
    name: 'Name',
    city: 'City',
    continue: 'Continue',
    product: 'List your first product',
    productBody: 'Buyers can order it as soon as you save it. You can add more from your factory page.',
    productName: 'Product name',
    category: 'Category',
    price: 'Price (QAR)',
    quote: 'No list price — buyers request a quote',
    moq: 'Minimum order',
    list: 'List this product',
    skip: 'I’ll add products later',
    step: (n: number, total: number) => `Step ${n} of ${total}`,
  },
  ar: {
    buyer: 'أشتري التغليف',
    buyerBody: 'اطلب العلب والأكياس والأكواب لمطابخك ومتاجرك.',
    factory: 'أورّد التغليف',
    factoryBody: 'سجّل مصنعك واعرض ما يمكن للمشترين طلبه.',
    who: 'كيف ستستخدم باك أب؟',
    company: 'شركتك',
    factoryName: 'مصنعك',
    name: 'الاسم',
    city: 'المدينة',
    continue: 'متابعة',
    product: 'أضف أول منتج',
    productBody: 'يستطيع المشترون طلبه فور حفظه. يمكنك إضافة المزيد من صفحة المصنع.',
    productName: 'اسم المنتج',
    category: 'التصنيف',
    price: 'السعر (ريال قطري)',
    quote: 'بدون سعر — المشترون يطلبون عرض سعر',
    moq: 'الحد الأدنى',
    list: 'اعرض هذا المنتج',
    skip: 'سأضيف المنتجات لاحقاً',
    step: (n: number, total: number) => `الخطوة ${n} من ${total}`,
  },
};

export default function OnboardingPage() {
  const locale: Locale = useParams().locale === 'ar' ? 'ar' : 'en';
  const t = copy[locale];
  const { user, ready } = useAuth();
  const [role, setRole] = useState<RoleChoice | null>(null);
  const [step, setStep] = useState<'role' | 'organisation' | 'product'>('role');
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [org, setOrg] = useState({ name: '', city: 'Doha' });

  useEffect(() => {
    if (ready && user?.onboardingCompleted) {
      window.location.assign(href(locale, homeFor(user)));
    }
  }, [ready, user, locale]);

  useEffect(() => {
    if (step !== 'product') return;
    get<Category[]>('/categories').then(setCategories).catch(() => setError('Could not load categories.'));
  }, [step]);

  async function finish(
    organisation: { name: string; city: string },
    product?: { productName: string; categoryId: string; price?: string; moq: number; quoteOnly: boolean },
  ) {
    if (!role) return;
    setBusy(true);
    setError('');
    try {
      const result = await post<{ accessToken: string; refreshToken: string; user: SessionUser }>('/auth/onboarding', {
        role,
        organisation: organisation.name,
        city: organisation.city,
        ...product,
      });
      storeSession(result);
      const dest = result.user.role === 'FACTORY' ? '/factory' : '/packaging';
      window.location.assign(href(locale, dest));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not finish setup.');
      setBusy(false);
    }
  }

  function saveOrg(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = { name: String(form.get('name') || ''), city: String(form.get('city') || 'Doha') };
    setOrg(next);
    if (role === 'FACTORY') setStep('product');
    else finish(next);
  }

  function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const quoteOnly = form.get('quoteOnly') === 'on';
    finish(org, {
      productName: String(form.get('productName') || ''),
      categoryId: String(form.get('categoryId') || ''),
      price: quoteOnly ? undefined : String(form.get('price') || ''),
      moq: Number(form.get('moq') || 100),
      quoteOnly,
    });
  }

  const total = role === 'FACTORY' ? 3 : 2;
  const index = step === 'role' ? 1 : step === 'organisation' ? 2 : 3;

  if (ready && !user) {
    return (
      <div className="container-page max-w-lg py-14">
        <h1 className="text-4xl font-semibold">{t.who}</h1>
        <p className="mt-3"><a className="underline" href={href(locale, '/register')}>Create an account</a> first.</p>
      </div>
    );
  }

  return (
    <div className="container-page max-w-lg py-14">
      <p className="text-sm text-muted">{t.step(index, total)}</p>
      {step === 'role' && (
        <>
          <h1 className="mt-2 text-4xl font-semibold">{t.who}</h1>
          <div className="mt-6 grid gap-3">
            <button type="button" className="rounded-2xl border border-line bg-white p-5 text-start hover:border-ink" onClick={() => { setRole('BUYER'); setStep('organisation'); }}>
              <span className="block text-xl font-semibold">{t.buyer}</span>
              <span className="mt-1 block text-sm text-muted">{t.buyerBody}</span>
            </button>
            <button type="button" className="rounded-2xl border border-line bg-white p-5 text-start hover:border-ink" onClick={() => { setRole('FACTORY'); setStep('organisation'); }}>
              <span className="block text-xl font-semibold">{t.factory}</span>
              <span className="mt-1 block text-sm text-muted">{t.factoryBody}</span>
            </button>
          </div>
        </>
      )}
      {step === 'organisation' && (
        <>
          <h1 className="mt-2 text-4xl font-semibold">{role === 'FACTORY' ? t.factoryName : t.company}</h1>
          <form onSubmit={saveOrg} className="mt-6 space-y-3">
            <label htmlFor="name">{t.name}</label>
            <input id="name" name="name" required minLength={2} defaultValue={org.name} />
            <label htmlFor="city">{t.city}</label>
            <input id="city" name="city" defaultValue={org.city || 'Doha'} />
            {error && <p role="alert" className="text-sm text-[#8A3B12]">{error}</p>}
            <button className="btn btn-ink" type="submit" disabled={busy}>{t.continue}</button>
          </form>
        </>
      )}
      {step === 'product' && (
        <>
          <h1 className="mt-2 text-4xl font-semibold">{t.product}</h1>
          <p className="mt-2 text-muted">{t.productBody}</p>
          <form onSubmit={saveProduct} className="mt-6 space-y-3">
            <label htmlFor="productName">{t.productName}</label>
            <input id="productName" name="productName" required minLength={2} />
            <label htmlFor="categoryId">{t.category}</label>
            <select id="categoryId" name="categoryId" required defaultValue="">
              <option value="" disabled>{t.category}</option>
              {categories.map((category) => (
                <option key={category.id || category.slug} value={category.id}>{locale === 'ar' ? category.nameAr : category.name}</option>
              ))}
            </select>
            <label htmlFor="price">{t.price}</label>
            <input id="price" name="price" inputMode="decimal" placeholder="1.85" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="quoteOnly" />
              {t.quote}
            </label>
            <label htmlFor="moq">{t.moq}</label>
            <input id="moq" name="moq" type="number" min={1} defaultValue={100} required />
            {error && <p role="alert" className="text-sm text-[#8A3B12]">{error}</p>}
            <button className="btn btn-orange" type="submit" disabled={busy}>{t.list}</button>
          </form>
          <button type="button" className="mt-4 text-sm underline" disabled={busy} onClick={() => finish(org)}>{t.skip}</button>
        </>
      )}
    </div>
  );
}
