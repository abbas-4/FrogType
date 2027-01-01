import { describe, expect, it, vi } from 'vitest';
import { LAUNCH_MS, isSeededName, seededProfile, seededRows } from '../api/_seeded';
import { BOARDS } from '../api/leaderboards';
import { respond } from '../api/players';
import { mergeRows, type LeaderboardRow } from '../src/services/social';
import { achievementById, xpFor } from '../src/domain/achievements';

const NOW = Date.parse('2026-12-08T12:00:00Z');
const DAY = 86_400_000;
const real = (username: string, wpm: number): LeaderboardRow => ({
  rank: 0, username, wpm, accuracy: 96, mode: 'time', mode2: 60, duration_ms: 60_000, created_at: '2026-11-27T10:00:00Z',
});
const all = BOARDS.flatMap(([mode, mode2]) => seededRows(mode, mode2, NOW));
const names = [...new Set(all.map((r) => r.username))];

describe('seeded rows', () => {
  it('fill every board with plausible, deterministic, server-ordered results', () => {
    for (const [mode, mode2] of BOARDS) {
      const rows = seededRows(mode, mode2, NOW);
      expect(rows.length).toBeGreaterThanOrEqual(5);
      expect(rows.length).toBeLessThanOrEqual(16);
      expect(seededRows(mode, mode2, NOW)).toEqual(rows);
      expect(rows.map((r) => r.wpm)).toEqual([...rows.map((r) => r.wpm)].sort((a, b) => b - a));
      for (const r of rows) {
        expect(r).toMatchObject({ mode, mode2 });
        expect(r).not.toHaveProperty('seeded');
        expect(r.username).toMatch(/^[A-Za-z0-9_]{3,20}$/); // same rule as real usernames
        expect(r.username).not.toMatch(/demo|sample|test|bot|seed|fake/i);
      }
    }
  });

  it('keeps speeds in 20-75 wpm with most players 30-60, and accuracy mostly 90-99%', () => {
    for (const r of all) {
      expect(r.wpm).toBeGreaterThanOrEqual(20);
      expect(r.wpm).toBeLessThanOrEqual(75);
      expect(r.accuracy).toBeGreaterThan(88);
      expect(r.accuracy).toBeLessThanOrEqual(100);
    }
    expect(all.filter((r) => r.wpm >= 30 && r.wpm <= 60).length).toBeGreaterThan(all.length * 0.6);
    expect(all.filter((r) => r.accuracy >= 90 && r.accuracy <= 99).length).toBeGreaterThan(all.length * 0.9);
    expect(all.filter((r) => r.accuracy === 100).length).toBeLessThanOrEqual(2);
    expect(new Set(all.map((r) => r.wpm)).size).toBeGreaterThan(all.length * 0.8); // no repeated scores
  });

  it('makes wpm and duration agree with the test length', () => {
    for (const r of all) {
      if (r.mode === 'time') {
        expect(r.duration_ms).toBe(r.mode2 * 1000);
        const chars = (r.wpm * 5 * r.mode2) / 60;
        expect(Math.abs(chars - Math.round(chars))).toBeLessThan(0.05); // a whole number of typed characters
      } else {
        const chars = (r.wpm * 5 * r.duration_ms) / 60_000; // the chars a real test of this wpm and duration typed
        expect(chars / r.mode2).toBeGreaterThan(4.5);
        expect(chars / r.mode2).toBeLessThan(6);
      }
    }
  });

  it('dates every result between launch and now, spread over different days', () => {
    for (const r of all) {
      expect(Date.parse(r.created_at)).toBeGreaterThanOrEqual(LAUNCH_MS);
      expect(Date.parse(r.created_at)).toBeLessThanOrEqual(NOW);
    }
    expect(new Set(all.map((r) => r.created_at.slice(0, 10))).size).toBeGreaterThanOrEqual(7);
    expect(seededRows('time', 60, LAUNCH_MS)).toEqual([]); // nothing exists at launch time
    expect(seededRows('time', 60, NOW + 30 * DAY).length).toBeGreaterThanOrEqual(seededRows('time', 60, NOW).length);
  });
});

describe('seeded profiles', () => {
  it('match the player leaderboard history', () => {
    for (const name of names) {
      const p = seededProfile(name.toUpperCase(), NOW)!; // case-insensitive like real usernames
      const rows = all.filter((r) => r.username === name);
      expect(p.username).toBe(name);
      expect(p.best_wpm).toBe(Math.max(...rows.map((r) => r.wpm)));
      expect(p.total_tests).toBeGreaterThanOrEqual(rows.length);
      expect(Date.parse(p.created_at)).toBeGreaterThanOrEqual(LAUNCH_MS);
      for (const r of rows) expect(Date.parse(p.created_at)).toBeLessThan(Date.parse(r.created_at));
      expect(p.avg_accuracy).toBeGreaterThan(88);
      expect(p.avg_accuracy).toBeLessThan(99);
      expect(p.total_xp).toBeGreaterThan(p.total_tests * 5);
      expect(p.current_streak).toBeLessThanOrEqual(Math.ceil((NOW - Date.parse(p.created_at)) / DAY));
      expect(p.achievements).toEqual([...p.achievements].sort());
      expect(p.achievements.includes('tests-10')).toBe(p.total_tests >= 10);
      expect(p.achievements).toContain('first-test');
    }
  });

  it('list only what a real public profile could: verified, non-secret achievements with every easier step on their path', () => {
    const chains = [['wpm-30', 'wpm-50', 'wpm-75', 'wpm-100', 'wpm-125'], ['first-test', 'tests-10', 'tests-100', 'tests-500'], ['streak-3', 'streak-7', 'streak-30'], ['pb-first', 'pb-10'], ['time-1h', 'time-5h']];
    const listable = new Set([...chains.flat(), 'perfect', 'marathon-120']);
    for (const name of names) {
      const p = seededProfile(name, NOW)!;
      const rows = all.filter((r) => r.username === name);
      for (const id of p.achievements) {
        expect(listable.has(id), `${name}: ${id}`).toBe(true);
        expect(achievementById(id)!.secret, id).toBeFalsy();
      }
      for (const chain of chains) {
        const reached = chain.map((id) => p.achievements.includes(id));
        expect(reached, `${name}: ${chain.join(' > ')}`).toEqual([...reached].sort((x, y) => Number(y) - Number(x))); // no gaps
      }
      const realBest = Math.max(0, ...rows.filter((r) => r.duration_ms >= 10_000).map((r) => r.wpm));
      expect(p.achievements.includes('wpm-50')).toBe(realBest >= 50);
      expect(p.achievements.includes('marathon-120')).toBe(rows.some((r) => r.duration_ms >= 119_000));
      const achievementXp = p.achievements.reduce((sum, id) => sum + xpFor(achievementById(id)!), 0);
      expect(p.total_xp).toBeGreaterThan(p.total_tests * 5 + achievementXp);
    }
  });

  it('do not exist before the player joined, or for other names', () => {
    expect(seededProfile(names[0]!, LAUNCH_MS)).toBeNull();
    expect(seededProfile('someone_else', NOW)).toBeNull();
    expect(isSeededName('someone_else')).toBe(false);
  });
});

describe('/api/players', () => {
  const env = { url: 'https://x.supabase.co', key: 'anon' };
  const supabase = (taken: string[], ok = true) =>
    vi.fn(async (_: unknown, init?: RequestInit) => {
      const name = JSON.parse(String(init?.body)).p_username as string;
      return new Response(JSON.stringify(!taken.includes(name)), { status: ok ? 200 : 500 });
    }) as unknown as typeof fetch;
  const get = async (query: string, f: typeof fetch) => respond(new URL(`https://www.frogtype.me/api/players?${query}`), env, f, NOW);

  it('serves board rows minus names a real account holds', async () => {
    const [first, second] = seededRows('time', 60, NOW);
    const rows = (await (await get('mode=time&mode2=60', supabase([first!.username]))).json()) as LeaderboardRow[];
    expect(rows.map((r) => r.username)).not.toContain(first!.username);
    expect(rows[0]).toEqual(second);
  });

  it('serves a profile only while no real account holds the name, failing closed', async () => {
    const name = names[1]!;
    expect(await (await get(`username=${name}`, supabase([]))).json()).toMatchObject({ username: name, verified_tests: expect.any(Number) });
    expect(await (await get(`username=${name}`, supabase([name]))).json()).toBeNull();
    expect(await (await get(`username=${name}`, supabase([], false))).json()).toBeNull();
    expect(await (await respond(new URL(`https://x/api/players?username=${name}`), {}, supabase([]), NOW)).json()).toBeNull();
    const f = supabase([]);
    expect(await (await get('username=Abbas', f)).json()).toBeNull();
    expect(f).not.toHaveBeenCalled(); // other names never reach Supabase from here
  });

  it('rejects unknown boards', async () => {
    expect((await get('mode=time&mode2=45', supabase([]))).status).toBe(400);
  });
});

describe('mergeRows', () => {
  it('keeps real rows unchanged, first on ties, re-ranked and capped', () => {
    const extra = seededRows('time', 60, NOW);
    const top = extra[0]!;
    const reals = [real('speedy', 200), real('tied', top.wpm), real('slow', 10)];
    const merged = mergeRows(reals, extra);
    expect(merged.map((r) => r.rank)).toEqual(merged.map((_, i) => i + 1));
    expect(merged[0]!.username).toBe('speedy');
    expect(merged.at(-1)?.username).toBe('slow');
    expect(merged.findIndex((r) => r.username === 'tied')).toBe(merged.findIndex((r) => r.username === top.username) - 1);
    for (const r of reals) expect(merged.find((m) => m.username === r.username)).toEqual({ ...r, rank: expect.any(Number) });

    const full = Array.from({ length: 50 }, (_, i) => real(`player${i}`, 300 - i));
    expect(mergeRows(full, extra).map((r) => r.username)).toEqual(full.map((r) => r.username)); // real players push extras off
  });

  it('drops an extra row whose name a real row uses (any case)', () => {
    const name = seededRows('time', 60, NOW)[0]!.username;
    const merged = mergeRows([real(name.toUpperCase(), 50)], seededRows('time', 60, NOW));
    expect(merged.filter((r) => r.username.toLowerCase() === name).map((r) => r.wpm)).toEqual([50]);
  });
});
