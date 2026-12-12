import Link from 'next/link';
import { HeroArt } from '@/components/HeroArt';
import { serverGet } from '@/lib/server-api';
import { formatQAR } from '@/lib/currency';
import { copy, href, locName } from '@/lib/i18n';
import { Category, FactoryCard, Locale, Product } from '@/lib/types';

const icons = [
  <svg key="box" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 7.5 12 3l9 4.5v9L12 21 3 16.5v-9Z" /><path d="M12 12 3 7.5M12 12l9-4.5M12 12v9" /></svg>,
  <svg key="layers" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 16.5 9 5 9-5" /></svg>,
  <svg key="truck" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 7h11v8H3zM14 10h4l3 3v2h-7" /><circle cx="7" cy="17.5" r="1.5" /><circle cx="17" cy="17.5" r="1.5" /></svg>,
];

const industries = [
  ['food-service', 'Food service', 'الضيافة'],
  ['retail', 'Retail', 'التجزئة'],
  ['pharma', 'Pharma', 'الدواء'],
  ['logistics', 'Logistics', 'الخدمات اللوجستية'],
];

export default async function HomePage({ params }: { params: { locale: Locale } }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  const t = copy(locale);
  let categories: Category[] = [];
  let featured: Product[] = [];
  let factories: FactoryCard[] = [];
  let banner: { title: string; titleAr?: string | null; href?: string | null } | null = null;
  try {
    const home = await serverGet<{ categories: Category[]; featured: Product[]; factories: FactoryCard[]; banners: Array<{ title: string; titleAr?: string | null; href?: string | null }> }>('/home');
    categories = home.categories;
    featured = home.featured;
    factories = home.factories;
    banner = home.banners[0] || null;
  } catch {
    categories = [];
  }

  return (
    <div>
      {banner && (
        <div className="border-b border-line bg-[#EFE8DC] text-center text-sm">
          <Link href={href(locale, banner.href || '/packaging')} className="block px-4 py-2">
            {locale === 'ar' && banner.titleAr ? banner.titleAr : banner.title}
          </Link>
        </div>
      )}
      <section className="grid items-stretch md:grid-cols-2">
        <div className="order-1 flex flex-col justify-center px-5 py-12 md:py-20 md:ps-[max(1.25rem,calc((100vw-1240px)/2+2rem))] md:pe-14">
          <h1 className="max-w-[12ch] text-[46px] font-semibold leading-[0.96] tracking-[-0.04em] md:text-[68px]">
            {t.hero.line1}
            <br />
            {t.hero.line2}
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-muted">{t.hero.body}</p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Link href={href(locale, '/request-quote')} className="btn btn-ink">{t.hero.quote}</Link>
            <Link href={href(locale, '/packaging')} className="text-sm font-semibold underline underline-offset-4">{t.hero.browse}</Link>
          </div>
        </div>
        <div className="order-2">
          <HeroArt />
        </div>
      </section>

      <section className="border-t border-line" aria-label={t.services.map((item) => item.title).join(', ')}>
        <div className="hidden md:mx-auto md:grid md:max-w-[1180px] md:grid-cols-3 md:divide-x md:divide-line">
          {t.services.map((service, index) => (
            <div key={service.title} className="flex items-center justify-center gap-3 px-6 py-8">
              {icons[index]}
              <div>
                <p className="font-semibold">{service.title}</p>
              </div>
            </div>
          ))}
        </div>
        <ul className="mx-5 divide-y divide-line border-b border-line md:hidden">
          {t.services.map((service, index) => (
            <li key={service.title} className="flex items-center gap-3 py-4">
              {icons[index]}
              <span className="font-semibold">{service.title}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="container-page py-14">
        <div className="mb-6 flex items-end justify-between">
          <h2 className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">{t.formats}</h2>
          <Link href={href(locale, '/packaging')} className="text-sm font-semibold underline underline-offset-4">{t.allPackaging}</Link>
        </div>
        <div className="hidden gap-5 md:grid md:grid-cols-3">
          {categories.map((category) => (
            <Link key={category.slug} href={href(locale, `/category/${category.slug}`)} className="overflow-hidden rounded-2xl border border-line bg-card">
              <img src={category.imageUrl || '/images/mailer.svg'} alt="" className="aspect-[4/3] w-full object-cover" />
              <span className="flex items-center justify-between px-4 py-3 font-semibold">
                {locName(locale, category)}
                <span className="grid h-8 w-8 place-items-center rounded-full border border-line rtl:rotate-180">→</span>
              </span>
            </Link>
          ))}
        </div>
        <ul className="divide-y divide-line border-y border-line md:hidden">
          {categories.map((category) => (
            <li key={category.slug}>
              <Link href={href(locale, `/category/${category.slug}`)} className="flex items-center gap-3 py-3">
                <img src={category.imageUrl || '/images/mailer.svg'} alt="" className="h-14 w-14 rounded-lg object-cover" />
                <span className="flex-1 font-semibold">{locName(locale, category)}</span>
                <span className="rtl:rotate-180">›</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {featured.length > 0 && (
        <section className="container-page pb-6">
          <h2 className="text-3xl font-semibold tracking-tight">{t.featured}</h2>
          <p className="mt-2 max-w-xl text-muted">{t.featuredBody}</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.slice(0, 4).map((product) => (
              <Link key={product.id} href={href(locale, `/product/${product.slug}`)} className="rounded-2xl border border-line bg-card p-3">
                <img src={product.imageUrl || '/images/mailer.svg'} alt="" className="aspect-square w-full rounded-xl object-cover" />
                <p className="mt-3 font-semibold">{locName(locale, product)}</p>
                <p className="text-sm text-muted">{product.price ? formatQAR(product.price) : t.quoteOnly}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="container-page grid gap-4 py-12 md:grid-cols-2">
        <Link href={href(locale, '/packaging?instant=true')} className="rounded-3xl border border-line bg-white p-8">
          <p className="text-sm font-semibold text-orange">{t.pathsTitle}</p>
          <h3 className="mt-2 text-2xl font-semibold">{t.buyNow}</h3>
          <p className="mt-2 text-muted">{t.buyNowBody}</p>
        </Link>
        <Link href={href(locale, '/request-quote')} className="rounded-3xl bg-ink p-8 text-white">
          <h3 className="text-2xl font-semibold">{t.quotePath}</h3>
          <p className="mt-2 text-white/75">{t.quotePathBody}</p>
        </Link>
      </section>

      <section className="container-page pb-4">
        <h2 className="text-2xl font-semibold">{t.industries}</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {industries.map(([slug, enName, arName]) => (
            <Link key={slug} href={href(locale, `/packaging?industry=${slug}`)} className="rounded-2xl border border-line bg-card px-4 py-5 font-semibold">
              {locale === 'ar' ? arName : enName}
            </Link>
          ))}
        </div>
      </section>

      {factories.length > 0 && (
        <section className="container-page py-10">
          <h2 className="text-2xl font-semibold">{t.factories}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {factories.map((factory) => (
              <Link key={factory.slug} href={href(locale, `/supplier/${factory.slug}`)} className="rounded-2xl border border-line bg-card p-5">
                <p className="font-semibold">{locName(locale, factory)} {factory.verified ? '· ✓' : ''}</p>
                <p className="text-sm text-muted">{factory.city} · {factory.leadTimeDays} {t.days}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mx-5 mt-8 rounded-[28px] bg-ink px-6 py-14 text-white md:mx-auto md:w-[min(1180px,calc(100%-2.5rem))]">
        <h2 className="max-w-xl text-4xl font-semibold tracking-tight">{t.closeTitle}</h2>
        <p className="mt-3 max-w-lg text-white/70">{t.closeBody}</p>
        <Link href={href(locale, '/request-quote')} className="btn btn-orange mt-6">{t.hero.quote}</Link>
      </section>
    </div>
  );
}
