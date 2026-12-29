// vercel.json is the only thing between the deployed build and Vercel's defaults: without a rewrite a client-side
// route (/signup, /profile, /reset-password, email links) is a Vercel 404 on direct load, and without the headers the
// site can be framed (frame-ancestors cannot be set from the CSP <meta> tag). There is no catch-all rewrite, so unknown
// paths get a real 404 (dist/404.html) instead of a soft 404 copy of the homepage.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEMPLATE } from '../api/leaderboards';
import { aboutLogo, aboutShots } from '../src/domain/about';

const config = JSON.parse(readFileSync(resolve(__dirname, '../vercel.json'), 'utf8')) as {
  redirects: { source: string; has?: { value: string }[]; destination: string; permanent?: boolean }[];
  rewrites: { source: string; destination: string }[];
  functions: Record<string, { includeFiles?: string }>;
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

describe('vercel.json', () => {
  it('rewrites or redirects every client-side route in App.tsx, with no catch-all', () => {
    expect(config.rewrites.map((r) => r.source)).not.toContain('/(.*)');
    const app = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf8');
    const paths = [...app.matchAll(/path="([^"*]+)"/g)].map((m) => '/' + m[1]!.replaceAll(/:\w+/g, 'x'));
    expect(paths).toContain('/lessons/x');
    // shortcut: hand-converts the :param and :name(a|b) forms vercel.json uses; extend if it uses other path-to-regexp syntax
    const routed = [...config.rewrites, ...config.redirects.filter((r) => !r.has)];
    const sources = routed.map((r) => new RegExp('^' + r.source.replace(/:\w+(\([^)]*\))?/g, (_, g?: string) => g ?? '[^/]+') + '$'));
    for (const p of paths) expect(sources.some((re) => re.test(p)), p).toBe(true);
  });

  it('serves the build-time SEO pages (vite.config.ts seoPages) for their routes', () => {
    for (const page of ['lessons', 'about', 'privacy', 'terms']) {
      expect(config.rewrites).toContainEqual({ source: `/${page}`, destination: `/${page}/index.html` });
    }
    expect(config.rewrites).toContainEqual({ source: '/lessons/:id', destination: '/lessons/:id/index.html' });
    // /leaderboards is the same page with live rankings written in (api/leaderboards.ts), which needs the built page shipped with it
    expect(config.rewrites).toContainEqual({ source: '/leaderboards', destination: '/api/leaderboards' });
    // Vercel serves a static file before applying rewrites: a template under dist/ at that path would shadow the function.
    expect(config.functions['api/leaderboards.ts']?.includeFiles).toBe(TEMPLATE);
    expect(TEMPLATE.startsWith('dist/')).toBe(false);
  });

  it('serves private, per-visitor routes the noindex shell, never the homepage', () => {
    for (const path of ['/stats', '/settings', '/profile', '/achievements', '/signin', '/signup', '/reset-password', '/history/x', '/u/x', '/lessons/drill']) {
      const rule = config.rewrites.find((r) => new RegExp('^' + r.source.replace(/:\w+(\([^)]*\))?/g, (_, g?: string) => g ?? '[^/]+') + '$').test(path));
      expect(rule?.destination, path).toBe('/app.html');
    }
    expect(config.rewrites.map((r) => r.destination)).not.toContain('/index.html');
  });

  it('permanently redirects the retired /practice route to the homepage', () => {
    expect(config.redirects).toContainEqual({ source: '/practice', destination: '/', permanent: true });
  });

  it('redirects the vercel.app host to the canonical domain', () => {
    expect(config.redirects).toContainEqual(
      expect.objectContaining({ has: [expect.objectContaining({ value: 'frogtype.vercel.app' })], destination: 'https://www.frogtype.me/:path*' }),
    );
    // Vercel's "/:path*" does not match the bare homepage (it answered 200 live), so the root needs its own rule
    expect(config.redirects).toContainEqual(
      expect.objectContaining({ source: '/', has: [expect.objectContaining({ value: 'frogtype.vercel.app' })], destination: 'https://www.frogtype.me/' }),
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
    // One group for every crawler (a named group would replace these rules for that bot, not add to them)
    expect(robots.match(/^User-agent:/gm)).toEqual(['User-agent:']);
    expect(robots).toMatch(/^Disallow: \/u\/$/m); // public profiles are user content
    expect(robots).toMatch(/^Disallow: \/api\/$/m);
    // Private routes must stay fetchable so crawlers can see their noindex
    for (const path of ['/stats', '/settings', '/profile', '/signin', '/history/']) expect(robots).not.toMatch(new RegExp(`^Disallow: ${path}`, 'm'));
  });

  it('serves one IndexNow key file, named after the key it holds (scripts/indexnow.sh)', () => {
    const keys = readdirSync(resolve(__dirname, '../public')).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
    expect(keys).toHaveLength(1);
    expect(read(`public/${keys[0]}`)).toBe(keys[0]!.replace('.txt', ''));
  });

  // The sitemap is written by the build (vite.config.ts seoPages); e2e/seo.spec.ts checks it.
  it('index.html is indexable and canonical to www.frogtype.me, the host Vercel serves', () => {
    const html = read('index.html');
    expect(html).toContain('<link rel="canonical" href="https://www.frogtype.me/" />');
    expect(html).not.toMatch(/noindex/i);
    expect(html).not.toContain('https://frogtype.me');
  });

  it('index.html has a 1200x630 social image and a large Twitter card', () => {
    const html = read('index.html');
    expect(html).toContain('<meta property="og:image" content="https://www.frogtype.me/og-image.png" />');
    expect(html).toContain('<meta property="og:image:width" content="1200" />');
    expect(html).toContain('<meta property="og:image:height" content="630" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain('<meta name="twitter:image" content="https://www.frogtype.me/og-image.png" />');
    // PNG IHDR: width and height are big-endian uint32s at bytes 16 and 20
    const png = readFileSync(resolve(__dirname, '../public/og-image.png'));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(100_000);
  });

  it('every icon the page, manifest and docs site name exists, is square and as big as declared; Google gets a raster one', () => {
    // PNG: IHDR width/height at bytes 16 and 20. ICO: a 16-byte entry per image from byte 6, width/height bytes (0 = 256).
    const dims = (file: string): [number, number][] => {
      const b = readFileSync(resolve(__dirname, '..', file)); // throws if the file is missing
      if (file.endsWith('.png')) return [[b.readUInt32BE(16), b.readUInt32BE(20)]];
      if (file.endsWith('.ico')) return Array.from({ length: b.readUInt16LE(4) }, (_, i) => [b[6 + i * 16] || 256, b[7 + i * 16] || 256]);
      return [];
    };
    const html = read('index.html');
    const links = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"([^>]*)>/g)].map((m) => ({ href: /href="([^"]+)"/.exec(m[1]!)![1]!, sizes: /sizes="([^"]+)"/.exec(m[1]!)?.[1] }));
    const manifest = JSON.parse(read('public/site.webmanifest')) as { icons: { src: string; sizes: string }[] };
    for (const { href, sizes } of [...links, ...manifest.icons.map((i) => ({ href: i.src, sizes: i.sizes }))]) {
      const d = dims(`public${href}`);
      for (const [w, h] of d) expect(w, href).toBe(h);
      if (sizes && sizes !== 'any') expect(d.map(([w, h]) => `${w}x${h}`).sort(), href).toEqual(sizes.split(' ').sort());
    }
    for (const f of ['agents/app/favicon.ico', 'agents/app/apple-icon.png']) for (const [w, h] of dims(f)) expect(w, f).toBe(h);
    // Google Search reads no SVG favicons: it needs a raster one (48px+ recommended); browsers ask for /favicon.ico anyway
    expect(links[0]!.href).toBe('/favicon.ico');
    expect(Math.max(...links.flatMap((l) => dims(`public${l.href}`).map(([w]) => w)))).toBeGreaterThanOrEqual(48);
  });

  it('index.html structured data is valid JSON-LD describing the site, publisher and free web app', () => {
    const html = read('index.html');
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
    expect(blocks).toHaveLength(1);
    const graph = blocks[0]['@graph'] as Record<string, unknown>[];
    expect(blocks[0]['@context']).toBe('https://schema.org');
    expect(graph.map((n) => n['@type'])).toEqual(['WebSite', 'Organization', 'WebApplication']);
    const ids = new Set(graph.map((n) => n['@id']));
    for (const node of graph) {
      expect(node.url).toBe('https://www.frogtype.me/');
      const ref = (node.publisher as { '@id'?: string } | undefined)?.['@id'];
      if (ref) expect(ids.has(ref), ref).toBe(true);
    }
    expect(graph[2]).toMatchObject({ applicationCategory: 'EducationalApplication', offers: { price: '0', priceCurrency: 'USD' }, isAccessibleForFree: true });
    expect(graph[2]).not.toHaveProperty('aggregateRating'); // no ratings exist; never invent them
    // the same brand images /about shows
    const site = 'https://www.frogtype.me';
    expect(graph[1]!.image).toBe(site + aboutLogo.src);
    expect(graph[2]!.screenshot).toEqual(aboutShots.map((s) => site + s.src));
  });

  it('brand images exist at their declared size, stay light and have their own alt text', () => {
    const images = [aboutLogo, ...aboutShots.map((s) => ({ ...s, width: 1200, height: 630 }))];
    for (const { src, width, height } of images) {
      const png = readFileSync(resolve(__dirname, `../public${src}`));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], src).toEqual([width, height]);
      expect(png.length, src).toBeLessThan(100_000);
    }
    expect(new Set(images.map((i) => i.alt)).size).toBe(images.length);
  });
});
