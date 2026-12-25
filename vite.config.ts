import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { categories, keyFingers, lessons } from './src/domain/lessons.ts';
import { aboutIntro, aboutLogo, aboutSections, aboutShots } from './src/domain/about.ts';
import { privacy, terms } from './src/domain/legal.ts';
import { lessonGuidance } from './src/domain/lessonGuidance.ts';
import { dailyGuidance } from './src/domain/daily.ts';
import { MARKER as LEADERBOARD_MARKER, respond as leaderboardsResponse, templateFor } from './api/leaderboards.ts';
import { respond as playersResponse } from './api/players.ts';

const SITE = 'https://www.frogtype.me/';
const HOME_TITLE = 'FrogType – Free Online Typing Test &amp; Practice';
const HOME_DESCRIPTION =
  'Practice typing, improve your WPM and accuracy, take on daily typing challenges, and track your progress for free with FrogType.';

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/*
 * Crawler-visible body for each prerendered page. Crawlers that don't run JavaScript (most AI crawlers) read this HTML;
 * React's createRoot replaces it when the app mounts. It must stay visible and say what the app says: hidden or
 * different text for bots is cloaking.
 */
const p = (text: string) => `<p>${esc(text)}</p>`;
const a = (path: string, text: string) => `<a href="/${path}">${esc(text)}</a>`;
const SITE_NAV = `<nav aria-label="Site"><ul class="flex flex-wrap gap-4">${(
  [['', 'Typing test'], ['lessons', 'Lessons'], ['lessons/daily', 'Daily challenge'], ['leaderboards', 'Leaderboards'], ['about', 'About'], ['privacy', 'Privacy'], ['terms', 'Terms']] as const
)
  .map(([path, text]) => `<li>${a(path, text)}</li>`)
  .join('')}</ul></nav>`;
const body = (h1: string, inner: string) =>
  `<div class="mx-auto max-w-2xl space-y-3 py-6 text-sub">${SITE_NAV}<main><h1 class="text-2xl font-semibold text-text">${esc(h1)}</h1>${inner}</main></div>`;
const aboutSectionHtml = ({ title, paragraphs = [], features = [] }: (typeof aboutSections)[number]) =>
  `<section><h2>${esc(title)}</h2>${paragraphs.map(p).join('')}${
    features.length ? `<dl>${features.map(([name, text]) => `<dt>${esc(name)}</dt><dd>${esc(text)}</dd>`).join('')}</dl>` : ''
  }</section>`;

const legalBody = ({ title, intro, updated, sections, links }: typeof privacy) =>
  body(title, p(`Last updated ${updated}`) + p(intro) + sections.map(aboutSectionHtml).join('') + `<ul>${links.map(([text, href]) => `<li><a href="${href}">${esc(text)}</a></li>`).join('')}</ul>`);

const ABOUT_TITLE = 'About FrogType – Free Minimalist Typing Test';
const ABOUT_DESCRIPTION =
  'FrogType is a free, minimalist typing test and trainer: timed and word tests, lessons, a daily challenge, statistics and leaderboards. No account needed to type.';
const img = (src: string, alt: string, width: number, height: number) => `<img src="${src}" alt="${esc(alt)}" width="${width}" height="${height}" class="h-auto w-full" />`;
// matches the logo and the "Inside FrogType" section AboutPage shows
const ABOUT_BODY = body(
  'About FrogType',
  p('A free, minimalist typing test and practice site.') +
    img(aboutLogo.src, aboutLogo.alt, aboutLogo.width, aboutLogo.height) +
    p(aboutIntro) +
    `<section><h2>Inside FrogType</h2>${aboutShots
      .map((s) => `<figure>${img(s.src, s.alt, 1200, 630)}<figcaption>${a(s.path, s.name)}: ${esc(s.caption)}</figcaption></figure>`)
      .join('')}</section>` +
    aboutSections.map(aboutSectionHtml).join(''),
);
const imageUrl = (src: string) => SITE + src.slice(1);
/** The rest of the graph (#website, #organization) is in index.html, which every page copies. */
const ABOUT_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'AboutPage',
  '@id': `${SITE}about#page`,
  url: `${SITE}about`,
  name: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  isPartOf: { '@id': `${SITE}#website` },
  mainEntity: { '@id': `${SITE}#organization` },
  primaryImageOfPage: { '@type': 'ImageObject', contentUrl: imageUrl(aboutLogo.src), caption: aboutLogo.alt, width: aboutLogo.width, height: aboutLogo.height },
  image: aboutShots.map((s) => ({ '@type': 'ImageObject', contentUrl: imageUrl(s.src), name: s.name, caption: s.alt, width: 1200, height: 630 })),
};

const HOME_BODY = body(
  'Free online typing test',
  p(HOME_DESCRIPTION) +
    p('Start typing to begin a test. Choose a timed test of 15, 30, 60 or 120 seconds, a word test of 10, 25, 50 or 100 words, zen mode, or your own custom text. No account needed.') +
    aboutSectionHtml(aboutSections.find((s) => s.features)!),
);

/** Public pages Google should index on their own; the build also lists them in sitemap.xml. */
const SEO_PAGES = [
  {
    path: 'lessons',
    component: 'LessonsPage',
    title: 'Typing Lessons – FrogType',
    description:
      'Free typing lessons from the home row to speed training. Learn finger placement, build accuracy and take the daily typing challenge on FrogType.',
    body: body(
      'Typing lessons',
      p('Free typing lessons from the home row to speed training. Each lesson has a target speed and accuracy to pass.') +
        categories
          .map(
            (c) =>
              `<section><h2>${esc(c.title)}</h2><ul>${lessons
                .filter((l) => l.category === c.id)
                .map((l) => `<li>${a(`lessons/${l.id}`, l.title)}: ${esc(l.description)} (target ${l.targetWpm} WPM at ${l.targetAccuracy}% accuracy)</li>`)
                .join('')}</ul></section>`,
          )
          .join(''),
    ),
  },
  {
    path: 'leaderboards',
    component: 'LeaderboardsPage',
    title: 'Typing Leaderboards – FrogType',
    description: 'See the fastest typists on FrogType’s timed typing test leaderboards and compare your WPM with friends.',
    body: body(
      'Typing leaderboards',
      p("Leaderboards rank each player's best verified result for every test mode: timed tests of 15, 30, 60 and 120 seconds and word tests of 10, 25, 50 and 100 words.") +
        LEADERBOARD_MARKER + // api/leaderboards.ts writes the current real rankings here
        p('Create a free account to appear on the leaderboards and to compare results with friends.'),
    ),
  },
  {
    path: 'about',
    component: 'AboutPage',
    title: ABOUT_TITLE,
    description: ABOUT_DESCRIPTION,
    body: ABOUT_BODY,
  },
  {
    path: 'privacy',
    component: 'LegalPage',
    title: 'Privacy – FrogType',
    description: 'What FrogType stores about you, why, who can see it, how to download or delete it, and what stays in your browser when you type without an account.',
    body: legalBody(privacy),
  },
  {
    path: 'terms',
    component: 'LegalPage',
    title: 'Terms – FrogType',
    description: 'The rules for using FrogType: accounts, fair use, leaderboards, what happens to what you add, and what this free service does not promise.',
    body: legalBody(terms),
  },
  {
    path: 'lessons/daily',
    component: 'DailyChallengePage',
    title: 'Daily Typing Challenge – FrogType',
    description: 'A new typing challenge every day, the same for everyone. Take today’s free daily typing challenge on FrogType.',
    body: body(
      'Daily typing challenge',
      p("A new typing challenge each day, the same for everyone. Reach the day's target speed and accuracy to complete it.") +
        // matches the section DailyChallengePage shows under the test
        `<h2>How the daily challenge works</h2>${dailyGuidance.map(p).join('')}` +
        `<p>${a('lessons', 'More typing lessons')}</p>`,
    ),
  },
  ...lessons.map((l, i) => {
    // guidance, course position, keys and neighbours match what LessonPlayerPage shows under the typing test
    const category = categories.find((c) => c.id === l.category)!;
    const keys = keyFingers(l);
    const [prev, next] = [lessons[i - 1], lessons[i + 1]];
    return {
      path: `lessons/${l.id}`,
      component: 'LessonPlayerPage',
      title: esc(`${l.title} (${category.title}) – Typing Lesson – FrogType`),
      description: esc(`${l.title} (${category.title}): ${l.description} Free typing lesson on FrogType: reach ${l.targetWpm} WPM at ${l.targetAccuracy}% accuracy.`),
      body: body(
        l.title,
        p(l.description) +
          p(`Goal: ${l.targetWpm} WPM at ${l.targetAccuracy}% accuracy. Lesson ${i + 1} of ${lessons.length}, in ${category.title} (${category.level}).`) +
          (keys.length ? p(`New keys: ${keys.join(', ')}.`) : '') +
          `<h2>Practice text</h2>${p(l.text)}` +
          `<h2>How to practise</h2>${p(lessonGuidance[l.id]!)}` +
          `<nav aria-label="Previous and next lesson"><ul>${[
            prev && `<li>${a(`lessons/${prev.id}`, `Previous lesson: ${prev.title}`)}</li>`,
            next && `<li>${a(`lessons/${next.id}`, `Next lesson: ${next.title}`)}</li>`,
            `<li>${a('lessons', 'All typing lessons')}</li>`,
          ]
            .filter(Boolean)
            .join('')}</ul></nav>`,
      ),
    };
  }),
];

/** llmstxt.org summary for AI tools. A convenience only: every page it lists is also served as readable HTML. */
const LLMS_TXT = `# FrogType

> Free online typing test and trainer: timed and word tests, typing lessons, a daily challenge, statistics and leaderboards. No account needed to type.

FrogType runs in the browser. The pages below are also served as plain HTML, so they can be read without JavaScript.

## Main pages

- [Typing test](${SITE}): timed tests of 15, 30, 60 or 120 seconds, word tests of 10, 25, 50 or 100 words, zen mode and custom text
- [Typing lessons](${SITE}lessons): ${lessons.length} lessons from the home row to speed training, each with a target speed and accuracy
- [Daily typing challenge](${SITE}lessons/daily): a new challenge each day, the same for everyone
- [Leaderboards](${SITE}leaderboards): top verified results from real players for each test mode, refreshed every few minutes
- [About](${SITE}about): what FrogType is for and how it works
- [Privacy](${SITE}privacy): what is stored, who can see it, and how to download or delete it
- [Terms](${SITE}terms): the rules for using FrogType

## Lessons

${lessons.map((l) => `- [${l.title}](${SITE}lessons/${l.id}): ${l.description} Target ${l.targetWpm} WPM at ${l.targetAccuracy}% accuracy.`).join('\n')}

## Optional

- [Source code](https://github.com/abbas-4/FrogType)
`;

/**
 * The SPA serves one index.html everywhere, so every route would claim the homepage's title and canonical.
 * Write <page>/index.html copies with their own head tags and a crawler-visible body; vercel.json rewrites each route to its copy.
 */
function seoPages(): Plugin {
  return {
    name: 'frogtype-seo-pages',
    apply: 'build',
    writeBundle({ dir = 'dist' }, bundle) {
      // A page's own chunk is otherwise found only after the entry has loaded and run; naming it in the HTML fetches both at once.
      const preloads = (page: string, html: string) => {
        const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
        const chunk = chunks.find((c) => c.facadeModuleId?.endsWith(`/src/pages/${page}.tsx`));
        if (!chunk) throw new Error(`frogtype-seo-pages: no chunk for ${page}`);
        return [chunk.fileName, ...chunk.imports]
          .filter((file) => !html.includes(file))
          .map((file) => `  <link rel="modulepreload" crossorigin href="/${file}">\n  `)
          .join('');
      };
      const html = readFileSync(join(dir, 'index.html'), 'utf8');
      const root = '<div id="root"></div>';
      const withBody = (page: string, inner: string) => page.replace(root, () => `<div id="root">${inner}</div>`);
      for (const page of SEO_PAGES) {
        const url = `${SITE}${page.path}`;
        const swaps: [string, string][] = [
          [HOME_TITLE, page.title],
          [HOME_DESCRIPTION, page.description],
          [`href="${SITE}"`, `href="${url}"`],
          [`property="og:url" content="${SITE}"`, `property="og:url" content="${url}"`],
          [root, root], // only asserts it is there; the body goes in after the swaps so they cannot touch it
        ];
        let out = html;
        for (const [from, to] of swaps) {
          // Fail the build rather than ship a page that still claims to be the homepage.
          if (!out.includes(from)) throw new Error(`frogtype-seo-pages: "${from}" not found in index.html`);
          out = out.replaceAll(from, to);
        }
        if (page.component) out = out.replace('</head>', () => `${preloads(page.component, html)}</head>`);
        if (page.path === 'about') out = out.replace('</head>', () => `  <script type="application/ld+json">${JSON.stringify(ABOUT_JSON_LD)}</script>\n  </head>`);
        // /leaderboards is served by api/leaderboards.ts, which reads its page from outside the output folder (see templateFor)
        const file = page.path === 'leaderboards' ? templateFor(dir) : join(dir, page.path, 'index.html');
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, withBody(out, page.body));
      }

      // Google's image sitemap extension: /about is the page that shows the logo and screenshots
      const images = [aboutLogo, ...aboutShots].map((i) => `<image:image><image:loc>${imageUrl(i.src)}</image:loc></image:image>`).join('');
      const urls = ['', ...SEO_PAGES.map((p) => p.path)].map((p) => `  <url><loc>${SITE}${p}</loc>${p === 'about' ? images : ''}</url>`);
      writeFileSync(
        join(dir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`,
      );
      writeFileSync(join(dir, 'llms.txt'), LLMS_TXT);

      // No canonical, noindex, empty root. Vercel serves 404.html (status 404) for any path vercel.json does not rewrite, and
      // vercel.json rewrites the private, per-visitor routes (/stats, /settings, /u/…) to app.html, so none of them claims
      // to be the homepage or shows its text.
      const canonical = `<link rel="canonical" href="${SITE}" />`;
      const robots = '<meta name="robots" content="max-image-preview:large" />';
      for (const tag of [canonical, robots]) if (!html.includes(tag)) throw new Error(`frogtype-seo-pages: "${tag}" not found in index.html`);
      const shell = html.replace(canonical, '').replace(robots, '<meta name="robots" content="noindex" />');
      writeFileSync(join(dir, '404.html'), shell);
      writeFileSync(join(dir, 'app.html'), shell);
      // Last: everything above starts from the empty-root index.html.
      writeFileSync(join(dir, 'index.html'), withBody(html, HOME_BODY));
    },
  };
}

/** build.license covers bundled JavaScript only; add the font and the CSS that ship too. Linked from /terms. */
const LICENSE_FILE = 'third-party-licenses.txt';
const extraLicenses: Plugin = {
  name: 'frogtype-extra-licenses',
  apply: 'build',
  writeBundle({ dir = 'dist' }) {
    for (const [name, file] of [['Roboto Mono', 'src/assets/fonts/roboto-mono-LICENSE.txt'], ['tailwindcss', 'node_modules/tailwindcss/LICENSE']] as const) {
      appendFileSync(join(dir, LICENSE_FILE), `\n## ${name}\n\n${readFileSync(file, 'utf8').trim()}\n`);
    }
  },
};

/** FT-09: one policy for the built page (meta tag, works on any host) and for `vite preview` (real headers, used by e2e). */
function securityPolicy(supabaseUrl: string | undefined, captcha: boolean) {
  let origin = '';
  try {
    origin = supabaseUrl ? new URL(supabaseUrl).origin : '';
  } catch {
    /* invalid URL: the app refuses it at runtime too */
  }
  const connect = ["'self'", origin, origin.replace(/^http/, 'ws')].filter(Boolean).join(' ');
  // Cloudflare Turnstile (src/components/Captcha.tsx) loads its script and renders its widget in an iframe from this origin
  const turnstile = captcha ? ' https://challenges.cloudflare.com' : '';
  const csp = [
    "default-src 'self'",
    `script-src 'self'${turnstile}`,
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    ...(captcha ? ['frame-src https://challenges.cloudflare.com'] : []),
  ];
  return {
    // frame-ancestors is ignored in <meta>; it must come from a response header (see docs/security/SECURITY-CHECKLIST.md)
    meta: csp.join('; '),
    headers: {
      'Content-Security-Policy': [...csp, "frame-ancestors 'none'"].join('; '),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const policy = securityPolicy(env.VITE_SUPABASE_URL, Boolean(env.VITE_TURNSTILE_SITE_KEY?.trim()));
  const cspMeta: Plugin = {
    name: 'frogtype-csp-meta',
    apply: 'build', // dev server needs inline HMR scripts
    transformIndexHtml: (html, { bundle }) => ({
      html: html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy.meta}" />`),
      // the header font is otherwise found only after the CSS has loaded and the header has rendered
      tags: Object.keys(bundle ?? {})
        .filter((file) => file.endsWith('.woff2'))
        .map((file) => ({ tag: 'link', injectTo: 'head', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `/${file}` } })),
    }),
  };
  // /api/players runs the Vercel function's code in dev and preview, so the app and e2e see the same extra rows.
  const playersApi: Connect.NextHandleFunction = (req, res, next) => {
    if (req.url?.split('?')[0] !== '/api/players') return next();
    playersResponse(new URL(req.url, 'http://localhost'), { url: env.VITE_SUPABASE_URL, key: env.VITE_SUPABASE_ANON_KEY })
      .then(async (r) => {
        res.writeHead(r.status, Object.fromEntries(r.headers));
        res.end(await r.text());
      })
      .catch(next);
  };
  // vite preview mirrors vercel.json's /leaderboards rewrite to the function, so e2e exercises the same code.
  const leaderboardsPreview: Plugin = {
    name: 'frogtype-leaderboards-preview',
    configureServer(server) {
      server.middlewares.use(playersApi);
    },
    configurePreviewServer(server) {
      const template = templateFor(resolve(server.config.root, server.config.build.outDir));
      server.middlewares.use(playersApi);
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== '/leaderboards') return next();
        leaderboardsResponse(readFileSync(template, 'utf8'))
          .then(async (r) => {
            // this runs before vite's preview.headers middleware, so add them here
            res.writeHead(r.status, { ...policy.headers, ...Object.fromEntries(r.headers) });
            res.end(await r.text());
          })
          .catch(next);
      });
    },
  };
  return {
    plugins: [react(), tailwindcss(), cspMeta, seoPages(), extraLicenses, leaderboardsPreview],
    build: { license: { fileName: LICENSE_FILE } },
    preview: { headers: policy.headers },
    resolve: {
      alias: Object.fromEntries(['realtime-js', 'storage-js'].map((name) => [`@supabase/${name}`, resolve(import.meta.dirname, 'src/services/supabaseUnused.ts')])),
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      server: { deps: { inline: ['@supabase/supabase-js'] } }, // so tests get the aliases above, like the build
      include: ['tests/**/*.test.{ts,tsx}'],
      // Unit tests run offline even when a developer's .env.local points at a real project.
      env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_TURNSTILE_SITE_KEY: '', VITE_DONATION_URL: '' },
    },
  };
});
