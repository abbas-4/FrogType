/** Runs against the production build (`next start`, see tests/server.ts): what crawlers and people actually receive. */
import { describe, expect, it } from 'vitest';
import { docs } from '@/lib/content';
import { lessons } from '@/lib/facts';
import { abs } from '@/lib/site';
import { PORT } from './server';

const BASE = `http://localhost:${PORT}`;
const get = (path: string, ua?: string) => fetch(BASE + path, { redirect: 'manual', headers: ua ? { 'User-Agent': ua } : {} });
const tag = (html: string, re: RegExp) => html.match(re)?.[1];

const AGENTS = {
  browser: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  Bingbot: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  GPTBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
  'OAI-SearchBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
  ClaudeBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  PerplexityBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
};

describe.each(docs.map((d) => [d.path, d] as const))('%s', (path, doc) => {
  it('is server-rendered, canonical and indexable', async () => {
    const res = await get(path);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(tag(html, /<title>([^<]*)<\/title>/)).toBe(doc.title.replaceAll('&', '&amp;'));
    expect(tag(html, /<link rel="canonical" href="([^"]+)"/)).toBe(abs(path));
    expect(tag(html, /<meta property="og:url" content="([^"]+)"/)).toBe(abs(path));
    expect(tag(html, /<meta name="description" content="([^"]+)"/)).toBeTruthy();
    expect(html).toContain('<meta name="robots" content="index, follow"/>');
    expect(html).toMatch(new RegExp(`<h1[^>]*>${doc.h1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('&', '&amp;')}</h1>`));
    for (const s of doc.sections) expect(html).toContain(`id="${s.id}"`);
    const ld = tag(html, /<script type="application\/ld\+json">([^<]*)<\/script>/);
    expect(() => JSON.parse(ld!)).not.toThrow();
    // the way out to the product is on every page
    expect(html).toContain('href="https://www.frogtype.me/"');
  });
});

describe('crawlers and people get the same page', () => {
  it.each(['/', '/lessons', '/features/leaderboard'])('%s: no redirect and identical HTML for every user agent', async (path) => {
    const bodies = await Promise.all(
      Object.values(AGENTS).map(async (ua) => {
        const res = await get(path, ua);
        expect(res.status, ua).toBe(200);
        expect(res.headers.get('location')).toBeNull();
        return res.text();
      }),
    );
    for (const b of bodies) expect(b).toBe(bodies[0]);
  });

  it('the curriculum is in the HTML without JavaScript', async () => {
    const html = await (await get('/lessons')).text();
    for (const l of lessons) expect(html, l.id).toContain(`https://www.frogtype.me/lessons/${l.id}`);
  });
});

describe('discovery files', () => {
  it('robots.txt allows everything and points at the sitemap', async () => {
    const txt = await (await get('/robots.txt')).text();
    expect(txt).toMatch(/User-Agent: \*\nAllow: \//);
    expect(txt).not.toMatch(/Disallow: \S/);
    expect(txt).toContain('Sitemap: https://agents.frogtype.me/sitemap.xml');
  });

  it('sitemap.xml lists exactly the pages', async () => {
    const xml = await (await get('/sitemap.xml')).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.sort()).toEqual(docs.map((d) => abs(d.path)).sort());
  });

  it.each(['/llms.txt', '/llms-full.txt'])('%s is plain UTF-8 text, open to other origins', async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect((await res.text()).startsWith('# FrogType')).toBe(true);
  });

  it('lessons.json has every lesson and no practice passages', async () => {
    const data = await (await get('/lessons.json')).json();
    expect(data.lessons.map((l: { id: string }) => l.id)).toEqual(lessons.map((l) => l.id));
    expect(data.lessons[0]).not.toHaveProperty('text');
  });
});

describe('links and errors', () => {
  it('every internal link on every page resolves', async () => {
    const hrefs = new Set<string>();
    for (const d of docs) {
      const html = await (await get(d.path)).text();
      for (const m of html.matchAll(/href="(\/[^"#]*)/g)) hrefs.add(m[1]!);
    }
    for (const href of hrefs) {
      if (href.startsWith('/_next/')) continue;
      expect((await get(href)).status, href).toBe(200);
    }
  });

  it('/go sends people to the product', async () => {
    const res = await get('/go');
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://www.frogtype.me/');
  });

  it('unknown paths are real 404s that are not indexed', async () => {
    const res = await get('/no-such-page');
    expect(res.status).toBe(404);
    expect(await res.text()).toMatch(/<meta name="robots" content="noindex"/);
  });

  it('nothing private ships in the build', async () => {
    const pages = await Promise.all(['/', '/llms-full.txt', '/lessons.json'].map(async (p) => (await get(p)).text()));
    for (const body of pages) expect(body).not.toMatch(/service_role|SUPABASE_[A-Z_]*KEY|eyJhbGci|sb_secret_/i);
  });
});
