// Vercel Function behind /leaderboards (vercel.json rewrite). Serves the build's prerendered page with the current real
// rankings written in, so crawlers that don't run JavaScript can read them. The browser app replaces this HTML on mount.
//
// Data comes only from the public get_leaderboard RPC with the anon key, exactly what any visitor's browser calls: it
// returns verified entries of players with show_on_leaderboard on, and no IDs or private fields. Seeded demo rows are
// added in the browser (src/data/seededLeaderboard.ts) and never reach this file.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const MARKER = '<!--leaderboard-rows-->';
// Outside the build's output folder on purpose: Vercel serves a static file at a path before it applies rewrites, so a
// dist/leaderboards/index.html would be served as-is at /leaderboards and this function would never run.
export const templateFor = (outDir: string) => `${outDir}-server/leaderboards.html`;
export const TEMPLATE = templateFor('dist');
export const BOARDS = [
  ['time', 15], ['time', 30], ['time', 60], ['time', 120],
  ['words', 10], ['words', 25], ['words', 50], ['words', 100],
] as const;
const LIMIT = 10;
const TIMEOUT_MS = 4000;

export interface Row {
  rank: number;
  username: string;
  wpm: number;
  accuracy: number;
  date: string; // YYYY-MM-DD
}
export interface Board {
  mode: string;
  mode2: number;
  rows: Row[];
}

const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

/** Keeps the five public fields of well-formed rows; anything malformed, or flagged as a demo row, is dropped. */
export function cleanRows(data: unknown): Row[] {
  if (!Array.isArray(data)) throw new Error('get_leaderboard did not return a list');
  return data.flatMap((r: Record<string, unknown> | null) => {
    if (!r || typeof r !== 'object' || 'seeded' in r || typeof r.username !== 'string' || typeof r.created_at !== 'string') return [];
    const rank = Number(r.rank);
    const wpm = Number(r.wpm);
    const accuracy = Number(r.accuracy);
    const created = new Date(r.created_at);
    if (![rank, wpm, accuracy, created.getTime()].every(Number.isFinite)) return [];
    return [{ rank, username: r.username, wpm, accuracy, date: created.toISOString().slice(0, 10) }];
  });
}

export function renderBoards(boards: Board[], now: Date): string {
  const sections = boards.map(({ mode, mode2, rows }) => {
    const name = esc(`${mode} ${mode2}`);
    if (rows.length === 0) return `<section><h2>${name}</h2><p>No verified results yet.</p></section>`;
    const body = rows
      .map(
        (r) =>
          `<tr><td>${r.rank}</td><td>${esc(r.username)}</td><td>${r.wpm.toFixed(1)}</td><td>${r.accuracy.toFixed(1)}%</td><td><time datetime="${r.date}">${r.date}</time></td></tr>`,
      )
      .join('');
    return `<section><h2>${name}</h2><table><caption>Top ${LIMIT} verified results, ${name}</caption><thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">WPM</th><th scope="col">Accuracy</th><th scope="col">Date</th></tr></thead><tbody>${body}</tbody></table></section>`;
  });
  const updated = now.toISOString();
  return `<p>Top ${LIMIT} verified results from real players for each test mode, updated <time datetime="${updated}">${updated.slice(0, 16).replace('T', ' ')} UTC</time>. Sample (demo) rows shown in the app are not included.</p>${sections.join('')}`;
}

export async function loadBoards(url: string | undefined, key: string | undefined, fetchImpl: typeof fetch = fetch): Promise<Board[]> {
  if (!url || !key) throw new Error('Supabase URL or anon key is not set');
  const endpoint = `${new URL(url).origin}/rest/v1/rpc/get_leaderboard`;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  return Promise.all(
    BOARDS.map(async ([mode, mode2]) => {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_scope: 'global', p_mode: mode, p_mode2: mode2, p_limit: LIMIT }),
        signal,
      });
      if (!res.ok) throw new Error(`get_leaderboard ${mode} ${mode2}: HTTP ${res.status}`);
      return { mode, mode2, rows: cleanRows(await res.json()).slice(0, LIMIT) };
    }),
  );
}

/** The page plus how long Vercel's CDN may cache it: 5 minutes with rankings, 1 minute for the static fallback. */
export async function buildPage(template: string, env: { url?: string; key?: string }, fetchImpl: typeof fetch = fetch, now = new Date()) {
  if (template.split(MARKER).length !== 2) throw new Error(`leaderboards template must contain ${MARKER} exactly once`);
  try {
    const boards = await loadBoards(env.url, env.key, fetchImpl);
    const rankings = renderBoards(boards, now);
    return { html: template.replace(MARKER, () => rankings), ttl: 300 }; // function form: no $-patterns from data
  } catch (e) {
    console.error('leaderboards: serving the page without rankings:', e instanceof Error ? e.message : e);
    return { html: template, ttl: 60 };
  }
}

/** The response for a template (also used by vite preview, vite.config.ts, so e2e runs this code path). */
export async function respond(template: string, env = { url: process.env.VITE_SUPABASE_URL, key: process.env.VITE_SUPABASE_ANON_KEY }) {
  const { html, ttl } = await buildPage(template, env);
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vercel-CDN-Cache-Control': `max-age=${ttl}, stale-while-revalidate=600`,
    },
  });
}

export async function GET(): Promise<Response> {
  // vercel.json includeFiles ships this file with the function; the build writes it (vite.config.ts seoPages).
  return respond(await readFile(join(process.cwd(), TEMPLATE), 'utf8'));
}

export const HEAD = GET;
