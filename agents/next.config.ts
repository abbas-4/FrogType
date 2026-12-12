import { join } from 'node:path';
import type { NextConfig } from 'next';

// The repo root, so pages can import FrogType's real lesson, achievement and keyboard modules from ../src.
const repoRoot = join(import.meta.dirname, '..');

const config: NextConfig = {
  turbopack: { root: repoRoot },
  outputFileTracingRoot: repoRoot,
  trailingSlash: false,
  poweredByHeader: false,
  async redirects() {
    return [
      // A short, human-friendly way out to the product. Same response for every client.
      { source: '/go', destination: 'https://www.frogtype.me/', permanent: false },
      { source: '/index', destination: '/', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        ],
      },
      {
        source: '/:file(llms.txt|llms-full.txt|lessons.json)',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
    ];
  },
};

export default config;
