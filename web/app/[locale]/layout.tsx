import { SiteFrame } from '@/components/SiteFrame';
import { serverGet } from '@/lib/server-api';
import { Locale } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: { locale: Locale } }) {
  const locale = params.locale === 'ar' ? 'ar' : 'en';
  let style: React.CSSProperties = {};
  try {
    const settings = await serverGet<{ primaryColor: string; inkColor: string; paperColor: string }>('/settings/public');
    style = { ['--orange' as string]: settings.primaryColor, ['--ink' as string]: settings.inkColor, ['--paper' as string]: settings.paperColor };
  } catch {
    style = {};
  }
  return (
    <div style={style}>
      <SiteFrame locale={locale}>{children}</SiteFrame>
    </div>
  );
}
