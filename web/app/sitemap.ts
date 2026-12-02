import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001';
  const paths = ['', '/packaging', '/services', '/gallery', '/for-vendors', '/about', '/how-it-works', '/contact', '/faq', '/terms', '/privacy', '/shipping-returns', '/request-quote'];
  return ['en', 'ar'].flatMap((locale) =>
    paths.map((path) => ({ url: `${base}/${locale}${path}`, changeFrequency: 'weekly' as const, priority: path === '' ? 1 : 0.6 })),
  );
}
