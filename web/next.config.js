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

const path = require('path');
const backendTrace = [
  '../backend/runtime/dist/**/*',
  '../backend/runtime/vendor/**/*',
  '../backend/runtime/prisma/**/*',
];

const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  images: { dangerouslyAllowSVG: true },
  experimental: {
    outputFileTracingRoot: path.join(__dirname, '..'),
    outputFileTracingIncludes: {
      // App Router entry names are normalized with the `app` segment kept,
      // so the include key has to be `/app/**` to cover /v1 and the pages
      // that call the API in-process.
      '/app/**': backendTrace,
    },
  },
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
