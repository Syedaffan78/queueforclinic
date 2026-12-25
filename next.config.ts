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
    return {
      beforeFiles: [
        // Sign-in is static HTML (public/login.html) served as the default root page
        // for instant mobile load (~0 kB React JS vs ~150 kB).
        { source: '/', destination: '/login.html' },
        { source: '/login', destination: '/login.html' },
        { source: '/login/:slug', destination: '/login.html' },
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
