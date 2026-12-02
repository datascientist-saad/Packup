import Link from 'next/link';
import { href } from '@/lib/i18n';
import { Locale } from '@/lib/types';

export default function VendorsPage({ params }: { params: { locale: Locale } }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  return (
    <div className="container-page grid items-center gap-10 py-16 md:grid-cols-2">
      <div>
        <p className="text-sm font-semibold text-orange">{locale === 'ar' ? 'للمصانع' : 'For vendors'}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight md:text-5xl">{locale === 'ar' ? 'اعرض تغليفك على مشترين في قطر.' : 'Put your packaging in front of Qatar buyers.'}</h1>
        <p className="mt-4 text-muted">List formats with a minimum, a price and a direct-purchase limit — or leave the price empty and take every order by quote. Deferred payment is opt-in, because you carry the credit.</p>
        <Link href={href(locale, '/register')} className="btn btn-orange mt-6">Register your factory</Link>
      </div>
      <img src="/images/pizza.svg" alt="" className="rounded-3xl border border-line" />
    </div>
  );
}
