/** @type {import('next').NextConfig} */
const bare = [
  'packaging',
  'services',
  'gallery',
  'for-vendors',
  'about',
  'how-it-works',
  'faq',
  'terms',
  'privacy',
  'shipping-returns',
  'contact',
  'request-quote',
  'cart',
  'checkout',
  'login',
  'register',
  'search',
  'account',
  'factory',
  'admin',
  'onboarding',
];

const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  images: { dangerouslyAllowSVG: true },
  async redirects() {
    return [
      { source: '/', destination: '/en', permanent: false },
      ...bare.map((path) => ({ source: `/${path}`, destination: `/en/${path}`, permanent: false })),
      ...bare.map((path) => ({ source: `/${path}/:path*`, destination: `/en/${path}/:path*`, permanent: false })),
      { source: '/category/:path*', destination: '/en/category/:path*', permanent: false },
      { source: '/product/:path*', destination: '/en/product/:path*', permanent: false },
      { source: '/supplier/:path*', destination: '/en/supplier/:path*', permanent: false },
      { source: '/order/:path*', destination: '/en/order/:path*', permanent: false },
      { source: '/auth/:path*', destination: '/en/auth/:path*', permanent: false },
    ];
  },
};

module.exports = nextConfig;
