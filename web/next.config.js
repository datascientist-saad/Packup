/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  images: { dangerouslyAllowSVG: true },
  async rewrites() {
    return [];
  },
};

module.exports = nextConfig;
