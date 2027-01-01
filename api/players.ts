// Vercel Function: /api/players?mode=time&mode2=60 returns extra global-board rows; /api/players?username=x returns a
// profile when get_public_profile has none. Both come from api/_seeded.ts and are served only under names that no real
// account holds (checked with the public username_available RPC; any doubt counts as taken), so a real player, public
// or private, always takes priority. No user token is involved: both RPCs are the anon calls any visitor can make.
import { isSeededName, seededProfile, seededRows } from './_seeded';
import { BOARDS } from './leaderboards';

type Env = { url?: string; key?: string };
const TIMEOUT_MS = 4000;
const TAKEN_TTL_MS = 5 * 60_000;
const takenCache = new Map<string, { taken: boolean; at: number }>();

/** True unless Supabase positively says no account holds this name. */
export async function isTaken(name: string, env: Env, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (!env.url || !env.key) return true;
  try {
    const res = await fetchImpl(`${new URL(env.url).origin}/rest/v1/rpc/username_available`, {
      method: 'POST',
      headers: { apikey: env.key, Authorization: `Bearer ${env.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_username: name }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return !res.ok || (await res.json()) !== true;
  } catch {
    return true;
  }
}

/** Board checks reuse a recent answer (the shared anon username-check budget is 300/min); profile checks never do. */
async function isTakenCached(name: string, env: Env, fetchImpl: typeof fetch, now: number) {
  const hit = takenCache.get(name);
  if (hit && now - hit.at < TAKEN_TTL_MS) return hit.taken;
  const taken = await isTaken(name, env, fetchImpl);
  takenCache.set(name, { taken, at: now });
  return taken;
}

const json = (body: unknown, cache: string) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', ...(cache === 'no-store' ? { 'Cache-Control': 'no-store' } : { 'Cache-Control': 'public, max-age=0, must-revalidate', 'Vercel-CDN-Cache-Control': cache }) } });

export async function respond(url: URL, env: Env, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<Response> {
  const username = url.searchParams.get('username');
  if (username !== null) {
    if (!isSeededName(username)) return json(null, 'no-store');
    const profile = seededProfile(username, now);
    if (!profile || (await isTaken(profile.username, env, fetchImpl))) return json(null, 'no-store');
    return json({ ...profile, unverified_xp: 0, verified_tests: profile.total_tests }, 'no-store');
  }
  const mode = url.searchParams.get('mode');
  const mode2 = Number(url.searchParams.get('mode2'));
  if (!BOARDS.some(([m, n]) => m === mode && n === mode2)) return new Response('Unknown board', { status: 400 });
  const rows = seededRows(mode as 'time' | 'words', mode2, now);
  const taken = await Promise.all(rows.map((r) => isTakenCached(r.username, env, fetchImpl, now)));
  return json(rows.filter((_, i) => !taken[i]), 'max-age=300, stale-while-revalidate=600');
}

const ENV = () => ({ url: process.env.VITE_SUPABASE_URL, key: process.env.VITE_SUPABASE_ANON_KEY });

export function GET(request: Request): Promise<Response> {
  return respond(new URL(request.url), ENV());
}
