import type { NextConfig } from 'next';

const securityHeaders = [
  // CSP set per-request with nonce in src/middleware.ts.
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // pdfkit standard fonts break when bundled (runtime 'Load failed' on booking routes)
  serverExternalPackages: ['@react-pdf/renderer', 'pdfkit'],
  async rewrites() {
    const landing = 'https://queueforclinic-landing-pages.vercel.app';
    return {
      beforeFiles: [
        // Sign-in is static HTML (public/login.html) served from the CDN: the React
        // page shipped ~150 kB of JS to show two fields and cost 3-5 s on a phone.
        { source: '/login', destination: '/login.html' },
        { source: '/login/:slug', destination: '/login.html' },
        { source: '/', destination: `${landing}/` },
        { source: '/features', destination: `${landing}/features.html` },
        { source: '/features.html', destination: `${landing}/features.html` },
        { source: '/how', destination: `${landing}/how.html` },
        { source: '/how.html', destination: `${landing}/how.html` },
        { source: '/plans', destination: `${landing}/plans.html` },
        { source: '/plans.html', destination: `${landing}/plans.html` },
        { source: '/pricing', destination: `${landing}/plans.html` },
        { source: '/contact', destination: `${landing}/contact.html` },
        { source: '/contact.html', destination: `${landing}/contact.html` },
        { source: '/who', destination: `${landing}/who.html` },
        { source: '/who.html', destination: `${landing}/who.html` },
        { source: '/faq', destination: `${landing}/faq.html` },
        { source: '/faq.html', destination: `${landing}/faq.html` },
        { source: '/robots.txt', destination: `${landing}/robots.txt` },
        { source: '/sitemap.xml', destination: `${landing}/sitemap.xml` },
        { source: '/assets/:path*', destination: `${landing}/assets/:path*` },
        { source: '/img/:path*', destination: `${landing}/img/:path*` },
      ],
    };
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
