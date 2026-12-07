import { expect, test } from '@playwright/test';

// vite.config.ts seoPages writes these at build time; vercel.json serves them (see tests/hosting-config.test.ts).
test('the build writes per-page heads, a full sitemap and a noindex 404 page', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of ['', 'lessons', 'leaderboards', 'about', 'lessons/daily', 'lessons/home-1']) {
    expect(sitemap).toContain(`<loc>https://www.frogtype.me/${path}</loc>`);
  }

  const lesson = await (await request.get('/lessons/home-1/index.html')).text();
  expect(lesson).toContain('<link rel="canonical" href="https://www.frogtype.me/lessons/home-1" />');
  expect(lesson).toContain('<title>Left hand home – Typing Lesson – FrogType</title>');

  const notFound = await (await request.get('/404.html')).text();
  expect(notFound).toContain('<meta name="robots" content="noindex" />');
  expect(notFound).not.toContain('rel="canonical"');
  expect(notFound).toContain('<div id="root"></div>');
});

// Most AI crawlers don't run JavaScript: the raw HTML must carry each public page's heading, text and links.
test('public pages carry readable content and links without JavaScript', async ({ request }) => {
  const raw = async (path: string) => (await request.get(path)).text();
  const nav = ['/', '/lessons', '/lessons/daily', '/leaderboards', '/about'].map((href) => `<a href="${href}">`);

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

  expect(await raw('/about/index.html')).toContain('FrogType is an independent project.');
  expect(await raw('/leaderboards/index.html')).toMatch(/<h1[^>]*>Typing leaderboards<\/h1>/);
});

test('the app replaces the prerendered content when it mounts', async ({ page }) => {
  await page.goto('/about');
  await expect(page.getByRole('heading', { level: 1, name: 'About FrogType' })).toHaveCount(1);
  await expect(page.getByRole('navigation', { name: 'Site' })).toHaveCount(0);
});
