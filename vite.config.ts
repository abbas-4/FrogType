import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { lessons } from './src/domain/lessons.ts';

const SITE = 'https://www.frogtype.me/';
const HOME_TITLE = 'FrogType – Free Online Typing Test &amp; Practice';
const HOME_DESCRIPTION =
  'Practice typing, improve your WPM and accuracy, compete in daily typing challenges, and track your progress for free with FrogType.';

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** Public pages Google should index on their own; the build also lists them in sitemap.xml. */
const SEO_PAGES = [
  {
    path: 'lessons',
    title: 'Typing Lessons – FrogType',
    description:
      'Free typing lessons from the home row to speed training. Learn finger placement, build accuracy and take the daily typing challenge on FrogType.',
  },
  {
    path: 'leaderboards',
    title: 'Typing Leaderboards – FrogType',
    description: 'See the fastest typists on FrogType’s timed typing test leaderboards and compare your WPM with friends.',
  },
  {
    path: 'about',
    title: 'About FrogType – Free Minimalist Typing Test',
    description:
      'FrogType is a free, minimalist typing test and trainer: timed and word tests, lessons, a daily challenge, statistics and leaderboards. No account needed to type.',
  },
  {
    path: 'lessons/daily',
    title: 'Daily Typing Challenge – FrogType',
    description: 'A new typing challenge every day, the same for everyone. Take today’s free daily typing challenge on FrogType.',
  },
  ...lessons.map((l) => ({
    path: `lessons/${l.id}`,
    title: esc(`${l.title} – Typing Lesson – FrogType`),
    description: esc(`${l.description} Free typing lesson on FrogType: reach ${l.targetWpm} WPM at ${l.targetAccuracy}% accuracy.`),
  })),
];

/**
 * The SPA serves one index.html everywhere, so every route would claim the homepage's title and canonical.
 * Write <page>/index.html copies with their own head tags; vercel.json rewrites each route to its copy.
 */
function seoPages(): Plugin {
  return {
    name: 'frogtype-seo-pages',
    apply: 'build',
    writeBundle({ dir = 'dist' }) {
      const html = readFileSync(join(dir, 'index.html'), 'utf8');
      for (const page of SEO_PAGES) {
        const url = `${SITE}${page.path}`;
        const swaps: [string, string][] = [
          [HOME_TITLE, page.title],
          [HOME_DESCRIPTION, page.description],
          [`href="${SITE}"`, `href="${url}"`],
          [`property="og:url" content="${SITE}"`, `property="og:url" content="${url}"`],
        ];
        let out = html;
        for (const [from, to] of swaps) {
          // Fail the build rather than ship a page that still claims to be the homepage.
          if (!out.includes(from)) throw new Error(`frogtype-seo-pages: "${from}" not found in index.html`);
          out = out.replaceAll(from, to);
        }
        mkdirSync(join(dir, page.path), { recursive: true });
        writeFileSync(join(dir, page.path, 'index.html'), out);
      }

      const urls = ['', ...SEO_PAGES.map((p) => p.path)].map((p) => `  <url><loc>${SITE}${p}</loc></url>`);
      writeFileSync(
        join(dir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
      );

      // Vercel serves 404.html, with a 404 status, for any path vercel.json does not rewrite; the SPA then shows NotFoundPage.
      const canonical = `<link rel="canonical" href="${SITE}" />`;
      if (!html.includes(canonical)) throw new Error(`frogtype-seo-pages: "${canonical}" not found in index.html`);
      writeFileSync(join(dir, '404.html'), html.replace(canonical, '<meta name="robots" content="noindex" />'));
    },
  };
}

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
    transformIndexHtml: (html) =>
      html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy.meta}" />`),
  };
  return {
    plugins: [react(), tailwindcss(), cspMeta, seoPages()],
    preview: { headers: policy.headers },
    test: {
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      include: ['tests/**/*.test.{ts,tsx}'],
      // Unit tests run offline even when a developer's .env.local points at a real project.
      env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_TURNSTILE_SITE_KEY: '', VITE_DONATION_URL: '' },
    },
  };
});
