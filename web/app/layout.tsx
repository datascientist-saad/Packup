import './globals.css';
import type { Metadata } from 'next';
import { Noto_Sans_Arabic, Outfit } from 'next/font/google';
import { headers } from 'next/headers';
import { Providers } from '@/components/Providers';

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit' });
const arabic = Noto_Sans_Arabic({ subsets: ['arabic'], weight: ['400', '500', '600', '700'], variable: '--font-arabic' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001'),
  title: { default: 'PackUp', template: '%s · PackUp' },
  description: 'Source custom packaging, store your stock and schedule delivery with PackUp in Qatar.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = headers().get('x-locale') === 'ar' ? 'ar' : 'en';
  return (
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} className={`${outfit.variable} ${arabic.variable}`}>
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
