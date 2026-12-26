import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { MARKER, TEMPLATE } from '../api/leaderboards';
import { lessons } from '../src/domain/lessons';
import { lessonGuidance } from '../src/domain/lessonGuidance';
import { dailyGuidance } from '../src/domain/daily';
import { aboutLogo, aboutShots } from '../src/domain/about';
import { privacy, terms } from '../src/domain/legal';

// vite.config.ts escapes body text the same way
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

// vite.config.ts seoPages writes these at build time; vercel.json serves them (see tests/hosting-config.test.ts).
test('the build writes per-page heads, a full sitemap and a noindex 404 page', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of ['', 'lessons', 'leaderboards', 'about', 'privacy', 'terms', 'lessons/daily', 'lessons/home-1']) {
    expect(sitemap).toContain(`<loc>https://www.frogtype.me/${path}</loc>`);
  }

  const lesson = await (await request.get('/lessons/home-1/index.html')).text();
  expect(lesson).toContain('<link rel="canonical" href="https://www.frogtype.me/lessons/home-1" />');
  expect(lesson).toContain('<title>Left hand home (Home row) – Typing Lesson – FrogType</title>');

  const notFound = await (await request.get('/404.html')).text();
  expect(notFound).toContain('<meta name="robots" content="noindex" />');
  expect(notFound).not.toContain('rel="canonical"');
  expect(notFound).toContain('<div id="root"></div>');

  // vercel.json serves this to /stats, /settings, /u/… (status 200): noindex, no canonical, no homepage text
  const shell = await (await request.get('/app.html')).text();
  expect(shell).toContain('<meta name="robots" content="noindex" />');
  expect(shell).not.toContain('rel="canonical"');
  expect(shell).toContain('<div id="root"></div>');
});

test('the sitemap is well formed and every URL is a 200 page that is canonical to itself', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toMatch(
    /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1">\n( {2}<url><loc>https:\/\/www\.frogtype\.me\/[a-z0-9/-]*<\/loc>(<image:image><image:loc>https:\/\/www\.frogtype\.me\/images\/[a-z-]+\.png<\/image:loc><\/image:image>)*<\/url>\n)+<\/urlset>\n$/,
  );
  const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]!);
  expect(new Set(locs).size).toBe(locs.length);
  expect(locs.length).toBe(7 + lessons.length); // home, lessons, leaderboards, about, privacy, terms, daily and every lesson
  for (const loc of locs) {
    const path = new URL(loc).pathname;
    // vercel.json maps the clean URL to this file, or to the function for /leaderboards (mirrored by vite preview)
    const res = await request.get(path === '/' || path === '/leaderboards' ? path : `${path}/index.html`);
    expect(res.status(), loc).toBe(200);
    const html = await res.text();
    expect(html, loc).toContain(`<link rel="canonical" href="${loc}" />`);
    expect(html, loc).toContain(`<meta property="og:url" content="${loc}" />`);
    expect(html, loc).not.toMatch(/noindex/);
    expect(html.match(/<h1[ >]/g), loc).toHaveLength(1);
    const id = path.match(/^\/lessons\/([a-z]+-\d+)$/)?.[1];
    if (id) expect(html, loc).toContain(`<h2>How to practise</h2><p>${esc(lessonGuidance[id]!)}</p>`);
  }
});

test('llms.txt lists the public pages and every lesson, and nothing private', async ({ request }) => {
  const res = await request.get('/llms.txt');
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(text).toMatch(/^# FrogType\n\n> /);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const [, loc] of sitemap.matchAll(/<loc>(.*?)<\/loc>/g)) expect(text).toContain(`](${loc})`);
  expect(text).not.toMatch(/\/u\/|\/stats|\/profile|\/settings/);
});

test('the leaderboards page has exactly one slot for live rankings, and is served by the function', async ({ request }) => {
  const html = readFileSync(TEMPLATE, 'utf8');
  expect(html.split(MARKER)).toHaveLength(2);
  expect(html.indexOf(MARKER)).toBeGreaterThan(html.indexOf('<h1'));
  // This suite builds with no Supabase, so the function serves the page as built
  const res = await request.get('/leaderboards');
  expect(res.headers()['vercel-cdn-cache-control']).toBe('max-age=60, stale-while-revalidate=600');
  expect(res.headers()['x-frame-options']).toBe('DENY');
  expect(await res.text()).toBe(html);
});

// Most AI crawlers don't run JavaScript: the raw HTML must carry each public page's heading, text and links.
test('public pages carry readable content and links without JavaScript', async ({ request }) => {
  const raw = async (path: string) => (await request.get(path)).text();
  const nav = ['/', '/lessons', '/lessons/daily', '/leaderboards', '/about', '/privacy', '/terms'].map((href) => `<a href="${href}">`);

  const home = await raw('/');
  expect(home).toMatch(/<h1[^>]*>Free online typing test<\/h1>/);
  for (const link of nav) expect(home).toContain(link);

  const lessonsPage = await raw('/lessons/index.html');
  expect(lessonsPage).toContain('<a href="/lessons/home-1">Left hand home</a>');
  expect(lessonsPage).toContain('<a href="/lessons/advanced-2">');

  const lesson = await raw('/lessons/home-1/index.html');
  expect(lesson).toMatch(/<h1[^>]*>Left hand home<\/h1>/);
  expect(lesson).toContain('asdf fdsa sad dad');
  expect(lesson).toContain('Goal: 15 WPM at 92% accuracy');
  expect(lesson).toContain('<h2>How to practise</h2><p>This lesson uses the left hand alone: pinky on A, ring finger on S');
  expect(lesson).toContain('New keys: A: left pinky, S: left ring finger, D: left middle finger, F: left index finger.');
  // each lesson links its neighbours, so crawlers reach every lesson from any one of them
  const i = lessons.findIndex((l) => l.id === 'home-1');
  expect(lesson).toContain(`<a href="/lessons/${lessons[i - 1]!.id}">Previous lesson: ${lessons[i - 1]!.title}</a>`);
  expect(lesson).toContain(`<a href="/lessons/${lessons[i + 1]!.id}">Next lesson: ${lessons[i + 1]!.title}</a>`);

  // the daily words change every day; this is the page's lasting text, the same the app shows under the test
  expect(await raw('/lessons/daily/index.html')).toContain(`<h2>How the daily challenge works</h2>${dailyGuidance.map((t) => `<p>${esc(t)}</p>`).join('')}`);

  expect(await raw('/about/index.html')).toContain('FrogType is an independent project.');
  expect(await raw('/leaderboards')).toMatch(/<h1[^>]*>Typing leaderboards<\/h1>/);

  for (const [path, doc] of [['/privacy', privacy], ['/terms', terms]] as const) {
    const html = await raw(`${path}/index.html`);
    for (const s of doc.sections) expect(html, path).toContain(`<h2>${esc(s.title)}</h2>`);
  }
  // the terms link this file, which the build writes: bundled packages, plus the font and CSS it cannot see
  const licenses = await raw('/third-party-licenses.txt');
  for (const name of ['react-dom', 'recharts', 'lucide-react', 'Roboto Mono', 'tailwindcss']) expect(licenses).toContain(name);
});

test('every crawler user agent gets the same HTML as a browser', async ({ request }) => {
  const agents = [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.3; +https://openai.com/gptbot',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
  ];
  for (const path of ['/', '/about/index.html', '/lessons/home-1/index.html', '/leaderboards', '/robots.txt']) {
    const bodies = await Promise.all(agents.map(async (ua) => (await request.get(path, { headers: { 'User-Agent': ua } })).text()));
    expect(new Set(bodies).size, path).toBe(1);
  }
  const html = await (await request.get('/', { headers: { 'User-Agent': agents[4]! } })).text();
  for (const asset of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    expect((await request.get(asset[1]!, { headers: { 'User-Agent': agents[4]! } })).status(), asset[1]).toBe(200);
  }
});

test('privacy and terms open from the footer and on direct load', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('navigation', { name: 'Site' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Terms' })).toBeVisible();
});

test('the app replaces the prerendered content when it mounts', async ({ page }) => {
  await page.goto('/about');
  await expect(page.getByRole('heading', { level: 1, name: 'About FrogType' })).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Site' })).toHaveCount(0);
});

// Google Images: the logo and screenshots must be in the sitemap, the raw HTML, the structured data and the rendered page.
test('the brand images are crawlable from /about and load there', async ({ page, request }) => {
  const images = [aboutLogo, ...aboutShots];
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const html = await (await request.get('/about/index.html')).text();
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
  expect(ld.map((d) => d['@type'] ?? 'graph')).toEqual(['graph', 'AboutPage']);
  expect([ld[1].primaryImageOfPage, ...ld[1].image].map((i) => i.contentUrl)).toEqual(images.map((i) => `https://www.frogtype.me${i.src}`));
  for (const { src, alt } of images) {
    expect(sitemap).toContain(`<image:loc>https://www.frogtype.me${src}</image:loc>`);
    expect(html).toContain(`<img src="${src}" alt="${esc(alt)}"`);
    const res = await request.get(src);
    expect(res.status(), src).toBe(200);
    expect(res.headers()['content-type'], src).toBe('image/png');
  }

  await page.goto('/about');
  await expect(page.getByRole('navigation', { name: 'Site' })).toHaveCount(0); // the app has replaced the prerendered body
  for (const { alt } of images) {
    const image = page.getByRole('img', { name: alt });
    await image.scrollIntoViewIfNeeded(); // the screenshots are lazy
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth), alt).toBe(1200);
  }
});

// Google indexes the rendered page: it must keep the lesson facts the prerendered HTML carries (see vite.config.ts).
test('a rendered lesson page shows its guidance, keys, course position and neighbouring lessons', async ({ page }) => {
  await page.goto('/lessons/home-2');
  await expect(page.getByRole('navigation', { name: 'Site' })).toHaveCount(0); // the app has replaced the prerendered body
  await expect(page.getByRole('heading', { level: 2, name: 'How to practise' })).toBeVisible();
  await expect(page.getByText(lessonGuidance['home-2']!, { exact: true })).toBeVisible();
  await expect(page.getByText(/^Lesson \d+ of \d+, in Home row \(Beginner\)\.$/)).toBeVisible();
  await expect(page.getByText(/New keys: J: right index finger, K: right middle finger/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Previous lesson: Left hand home' })).toHaveAttribute('href', '/lessons/home-1');
  await expect(page.getByRole('link', { name: 'Next lesson: Full home row' })).toHaveAttribute('href', '/lessons/home-3');
});

test('practice guidance survives rendering at every level of the course', async ({ page }) => {
  for (const id of ['beginner-2', 'punctuation-4', 'realworld-5']) {
    await page.goto(`/lessons/${id}`);
    await expect(page.getByRole('navigation', { name: 'Site' }), id).toHaveCount(0);
    await expect(page.getByText(lessonGuidance[id]!, { exact: true }), id).toBeVisible();
  }
});
