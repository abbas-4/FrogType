// vercel.json is the only thing between the deployed build and Vercel's defaults: without a rewrite a client-side
// route (/signup, /profile, /reset-password, email links) is a Vercel 404 on direct load, and without the headers the
// site can be framed (frame-ancestors cannot be set from the CSP <meta> tag). There is no catch-all rewrite, so unknown
// paths get a real 404 (dist/404.html) instead of a soft 404 copy of the homepage.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const config = JSON.parse(readFileSync(resolve(__dirname, '../vercel.json'), 'utf8')) as {
  redirects: { source: string; has: { value: string }[]; destination: string }[];
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

describe('vercel.json', () => {
  it('rewrites every client-side route in App.tsx, with no catch-all', () => {
    expect(config.rewrites.map((r) => r.source)).not.toContain('/(.*)');
    const app = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf8');
    const paths = [...app.matchAll(/path="([^"*]+)"/g)].map((m) => '/' + m[1]!.replaceAll(/:\w+/g, 'x'));
    expect(paths).toContain('/lessons/x');
    // shortcut: hand-converts the :param and :name(a|b) forms vercel.json uses; extend if it uses other path-to-regexp syntax
    const sources = config.rewrites.map((r) => new RegExp('^' + r.source.replace(/:\w+(\([^)]*\))?/g, (_, g?: string) => g ?? '[^/]+') + '$'));
    for (const p of paths) expect(sources.some((re) => re.test(p)), p).toBe(true);
  });

  it('serves the build-time SEO pages (vite.config.ts seoPages) for their routes', () => {
    for (const page of ['lessons', 'leaderboards', 'about']) {
      expect(config.rewrites).toContainEqual({ source: `/${page}`, destination: `/${page}/index.html` });
    }
    expect(config.rewrites).toContainEqual({ source: '/lessons/:id', destination: '/lessons/:id/index.html' });
  });

  it('redirects the vercel.app host to the canonical domain', () => {
    expect(config.redirects).toContainEqual(
      expect.objectContaining({ has: [expect.objectContaining({ value: 'frogtype.vercel.app' })], destination: 'https://www.frogtype.me/:path*' }),
    );
  });

  it('sends the security headers from SECURITY-CHECKLIST.md § 2 on every path', () => {
    const all = config.headers.find((h) => h.source === '/(.*)');
    const sent = Object.fromEntries((all?.headers ?? []).map((h) => [h.key, h.value]));
    expect(sent).toMatchObject({
      'Strict-Transport-Security': expect.stringContaining('max-age=63072000'),
      'Content-Security-Policy': expect.stringContaining("frame-ancestors 'none'"),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
    expect(sent['Permissions-Policy']).toContain('camera=()');
  });
});

// Search Console: the site must stay crawlable and point crawlers at the sitemap on the canonical domain.
describe('SEO files', () => {
  const read = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8');

  it('robots.txt allows the homepage and references the sitemap', () => {
    const robots = read('public/robots.txt');
    expect(robots).not.toMatch(/^Disallow:\s*\/\s*$/m);
    expect(robots).toContain('Sitemap: https://www.frogtype.me/sitemap.xml');
  });

  // The sitemap is written by the build (vite.config.ts seoPages); e2e/seo.spec.ts checks it.
  it('index.html is indexable and canonical to www.frogtype.me, the host Vercel serves', () => {
    const html = read('index.html');
    expect(html).toContain('<link rel="canonical" href="https://www.frogtype.me/" />');
    expect(html).not.toMatch(/noindex/i);
    expect(html).not.toContain('https://frogtype.me');
  });
});
