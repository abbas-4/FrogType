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
});
