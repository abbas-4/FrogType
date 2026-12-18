import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BRANCHES, TIER_XP, achievementById, achievements, newlyUnlocked, xpFor, type AchievementContext } from '../src/domain/achievements';
import { lessons } from '../src/domain/lessons';
import { reconcileAchievements, recordResult } from '../src/domain/recordResult';
import { emptyProgress } from '../src/persistence/storage';
import type { Progress, TestResult } from '../src/types';
import { makeResult } from './fixtures';

const T = (over: Partial<TestResult> = {}) => makeResult(over);
const many = (n: number, over: Partial<TestResult> = {}) => Array.from({ length: n }, () => T(over));
/** Progress as the app keeps it: running totals match the history unless a case sets them. */
const P = (over: Partial<Progress> = {}): Progress => {
  const p = { ...emptyProgress(), ...over };
  const valid = p.history.filter((t) => t.valid);
  return over.totals ? p : { ...p, totals: { tests: valid.length, ms: valid.reduce((s, t) => s + t.durationMs, 0) } };
};
/** key-mashing: a few right keys by chance, the rest wrong */
const mash = { wpm: 1.2, accuracy: 3.1, chars: { correct: 2, incorrect: 60, extra: 0, missed: 0 } };
const pr = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `pr:${i}`, amount: 25, reason: 'New personal best', at: '' }));
const dailies = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-01-${String(i + 1).padStart(2, '0')}`, { date: '', bestWpm: 50, bestAccuracy: 95, completed: true }]));
const lesson = (over: Partial<Progress['lessons'][string]> = {}) => ({ attempts: 1, bestWpm: 30, bestAccuracy: 95, completed: true, firstWpm: 30, lastAt: '', ...over });
const passed = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, lesson()]));
const perfect = { accuracy: 100, chars: { correct: 50, incorrect: 0, extra: 0, missed: 0 } };
const day = (d: string) => `2026-01-${d}T12:00:00.000Z`;

interface Case {
  hit: Progress;
  miss: Progress[];
  /** longest streak [hit, miss] for the context; streaks themselves come from history (see "rewards") */
  streak?: [number, number];
}

const wpmCase = (n: number): Case => ({ hit: P({ history: [T({ wpm: n, durationMs: 10_000 })] }), miss: [P({ history: [T({ wpm: n - 0.1 })] }), P({ history: [T({ wpm: n + 20, durationMs: 9_999 })] })] });
const count = (n: number): Case => ({ hit: P({ history: many(n) }), miss: [P({ history: many(n - 1) }), P({ history: [...many(n - 1), T({ valid: false })] })] });
const oneOfEach = Object.fromEntries(BRANCHES.map((b) => [achievements.find((a) => a.branch === b.id)!.id, '2026-01-01']));
const allButSpeed = Object.fromEntries(Object.entries(oneOfEach).filter(([id]) => achievementById(id)!.branch !== 'speed'));

/** One passing and at least one near-miss progress per achievement. */
const cases: Record<string, Case> = {
  'wpm-30': wpmCase(30),
  'wpm-50': wpmCase(50),
  'wpm-75': wpmCase(75),
  'wpm-100': wpmCase(100),
  'wpm-125': wpmCase(125),
  perfect: { hit: P({ history: [T(perfect)] }), miss: [P({ history: [T({ ...perfect, chars: { ...perfect.chars, correct: 49 } })] }), P({ history: [T({ accuracy: 99.99 })] })] },
  'steady-80': { hit: P({ history: [T({ consistency: 80, durationMs: 30_000 })] }), miss: [P({ history: [T({ consistency: 79.99 })] }), P({ history: [T({ consistency: 95, durationMs: 29_999 })] })] },
  sharpshooter: {
    hit: P({ history: [...many(5, { accuracy: 60 }), ...many(20, { accuracy: 98 })] }), // only the last 20 count
    miss: [P({ history: many(19, { accuracy: 100 }) }), P({ history: [T({ accuracy: 97 }), ...many(19, { accuracy: 98 })] })],
  },
  'first-test': count(1),
  'tests-10': count(10),
  'tests-100': count(100),
  'tests-500': count(500),
  'pb-first': { hit: P({ xp: pr(1) }), miss: [P({ xp: [{ key: 'test:x', amount: 30, reason: '', at: '' }] })] },
  'pb-10': { hit: P({ xp: pr(10) }), miss: [P({ xp: pr(9) })] },
  'pb-leap': {
    hit: P({ history: [T({ wpm: 50 }), T({ wpm: 60 })] }),
    miss: [
      P({ history: [T({ wpm: 50 }), T({ wpm: 59.9 })] }),
      P({ history: [T({ wpm: 50 }), T({ wpm: 70, mode2: 60 })] }), // a different board is not a personal best
      P({ history: [T({ wpm: 40, mode: 'custom' }), T({ wpm: 60, mode: 'custom' })] }),
    ],
  },
  'first-lesson': { hit: P({ lessons: passed([lessons[0]!.id]) }), miss: [P({ lessons: { [lessons[0]!.id]: lesson({ completed: false }) } })] },
  'lesson-glowup': {
    hit: P({ lessons: { x: lesson({ bestWpm: 35, firstWpm: 20 }) } }),
    miss: [P({ lessons: { x: lesson({ bestWpm: 34.9, firstWpm: 20 }) } }), P({ lessons: { x: lesson({ bestWpm: 40, firstWpm: 0 }) } })],
  },
  'all-lessons': { hit: P({ lessons: passed(lessons.map((l) => l.id)) }), miss: [P({ lessons: passed(lessons.slice(1).map((l) => l.id)) })] },
  'daily-champion': { hit: P({ daily: dailies(1) }), miss: [P({ daily: { '2026-01-01': { date: '2026-01-01', bestWpm: 10, bestAccuracy: 90, completed: false } } })] },
  'daily-7': { hit: P({ daily: dailies(7) }), miss: [P({ daily: dailies(6) })] },
  'daily-30': { hit: P({ daily: dailies(30) }), miss: [P({ daily: dailies(29) })] },
  'streak-3': { hit: P(), miss: [P()], streak: [3, 2] },
  'streak-7': { hit: P(), miss: [P()], streak: [7, 6] },
  'streak-30': { hit: P(), miss: [P()], streak: [30, 29] },
  'marathon-120': { hit: P({ history: [T({ durationMs: 119_000 })] }), miss: [P({ history: [T({ durationMs: 118_999 })] })] },
  'time-1h': { hit: P({ history: many(120, { durationMs: 30_000 }) }), miss: [P({ history: many(119, { durationMs: 30_000 }) })] },
  'time-5h': {
    hit: P({ history: many(300, { durationMs: 60_000 }) }),
    miss: [P({ history: many(299, { durationMs: 60_000 }) }), P({ history: many(300, { durationMs: 60_000 }), totals: { tests: 300, ms: 17_999_999 } })], // the totals decide, not the history
  },
  'combo-triple': {
    hit: P({ history: [T({ durationMs: 30_000, wpm: 60, accuracy: 98, consistency: 80 })] }),
    miss: [
      P({ history: [T({ durationMs: 29_999, wpm: 60, accuracy: 98, consistency: 80 })] }),
      P({ history: [T({ durationMs: 30_000, wpm: 59.9, accuracy: 98, consistency: 80 })] }),
      P({ history: [T({ durationMs: 30_000, wpm: 60, accuracy: 97.9, consistency: 80 })] }),
      P({ history: [T({ durationMs: 30_000, wpm: 60, accuracy: 98, consistency: 79.9 })] }),
      P({ history: [T({ wpm: 90, accuracy: 90, consistency: 90 }), T({ wpm: 40, accuracy: 100, consistency: 90 })] }), // split across two tests
    ],
  },
  'combo-renaissance': {
    hit: P({ achievements: oneOfEach }),
    miss: [P({ achievements: allButSpeed }), P({ achievements: { ...allButSpeed, 'combo-triple': 'x', 'secret-mirror': 'x' } })], // combos and secrets are not paths
  },
  'secret-mirror': {
    hit: P({ history: [T({ wpm: 96.5, accuracy: 97.2 })] }),
    miss: [
      P({ history: [T({ wpm: 96.4, accuracy: 97.9 })] }),
      P({ history: [T({ wpm: 0, accuracy: 0, chars: { correct: 0, incorrect: 40, extra: 0, missed: 0 } })] }), // 0 = 0 by mashing wrong keys
      P({ history: [T({ ...mash, wpm: 3, accuracy: 3.1 })] }),
      P({ history: [T({ wpm: 19.6, accuracy: 20.4 })] }), // under 20 WPM
      P({ history: [T({ wpm: 60, accuracy: 60.2, durationMs: 9_999 })] }),
      P({ history: [T({ wpm: 60, accuracy: 60.2, chars: { correct: 49, incorrect: 30, extra: 0, missed: 0 } })] }),
    ],
  },
  'secret-barely': {
    hit: P({ history: [T({ accuracy: 50.9 })] }),
    miss: [
      P({ history: [T({ accuracy: 51 })] }),
      P({ history: [T({ accuracy: 49.99 })] }),
      P({ history: [T(mash)] }),
      P({ history: [T({ accuracy: 50.5, durationMs: 9_999 })] }),
      P({ history: [T({ accuracy: 50.5, chars: { correct: 49, incorrect: 48, extra: 0, missed: 0 } })] }),
      P({ history: [T({ accuracy: 50.5, valid: false })] }),
    ],
  },
  'secret-polyglot': {
    hit: P({ history: [T({ language: 'english' }), T({ language: 'spanish' }), T({ language: 'german' })] }),
    miss: [P({ history: [T({ language: 'english' }), T({ language: 'spanish' }), T({ language: 'german', valid: false })] })],
  },
  'secret-explorer': {
    hit: P({ history: (['time', 'words', 'custom', 'zen', 'lesson', 'daily'] as const).map((mode) => T({ mode })) }),
    miss: [P({ history: (['time', 'words', 'custom', 'zen', 'lesson'] as const).map((mode) => T({ mode })) })],
  },
  'secret-comeback': {
    hit: P({ history: [T({ createdAt: day('01') }), T({ createdAt: day('31') })] }),
    miss: [
      P({ history: [T({ createdAt: day('01') }), T({ createdAt: day('30') })] }),
      P({ history: [T({ createdAt: day('01') })] }),
      P({ history: [T({ createdAt: day('01') }), T({ createdAt: day('16') }), T({ createdAt: day('31') })] }), // practice in between
    ],
  },
  'secret-frog-cursor': {
    hit: P({ history: [T(), T({ frogCursor: true })] }),
    miss: [
      P({ history: [T(), T()] }), // the regular cursor
      P({ history: [T({ frogCursor: true, valid: false })] }), // a test that does not count
      P({ history: [T({ frogCursor: true, durationMs: 9_999 })] }),
      P({ history: [T({ frogCursor: true, chars: { correct: 49, incorrect: 0, extra: 0, missed: 0 } })] }),
      P({ history: [T({ ...mash, frogCursor: true })] }),
    ],
  },
  'secret-untouchable': {
    hit: P({ history: [T(), ...many(5, perfect), T()] }),
    miss: [P({ history: [...many(4, perfect), T(), ...many(4, perfect)] }), P({ history: [...many(4, perfect), T({ accuracy: 99.5 })] })],
  },
};

const ctx = (progress: Progress, longest = 0): AchievementContext => ({ progress, currentStreak: longest, longestStreak: longest });

describe('achievement catalogue', () => {
  it('has 25–36 achievements with unique ids, titles, icons and map labels, including secrets', () => {
    expect(achievements.length).toBeGreaterThanOrEqual(25);
    expect(achievements.length).toBeLessThanOrEqual(36);
    for (const k of ['id', 'title', 'icon', 'short'] as const) expect(new Set(achievements.map((a) => a[k])).size).toBe(achievements.length);
    expect(achievements.filter((a) => a.secret).length).toBeGreaterThanOrEqual(5);
    expect(achievements.filter((a) => a.secret).every((a) => a.branch === 'secret')).toBe(true);
    for (const a of achievements) expect(a.short.length).toBeLessThanOrEqual(8);
  });

  it('keeps every achievement that existed before the map (no history is orphaned)', () => {
    const before = ['first-test', 'tests-10', 'tests-100', 'wpm-50', 'wpm-75', 'wpm-100', 'perfect', 'streak-7', 'streak-30', 'daily-champion', 'daily-7', 'first-lesson', 'all-lessons'];
    for (const id of before) expect(achievementById(id), id).toBeDefined();
  });

  it('combos bridge path nodes, and every path has at least three steps', () => {
    for (const a of achievements.filter((x) => x.links)) for (const l of a.links!) expect(achievementById(l)?.branch).not.toMatch(/combo|secret/);
    for (const b of BRANCHES) expect(achievements.filter((a) => a.branch === b.id).length).toBeGreaterThanOrEqual(3);
  });

  it('pays XP by rarity, within what the server ledger accepts (1..500)', () => {
    for (const a of achievements) {
      expect(xpFor(a)).toBe(TIER_XP[a.tier]);
      expect(xpFor(a)).toBeGreaterThan(0);
      expect(xpFor(a)).toBeLessThanOrEqual(500);
    }
  });
});

describe('unlock conditions', () => {
  it('there is a test case for every achievement', () => {
    expect(Object.keys(cases).sort()).toEqual(achievements.map((a) => a.id).sort());
  });

  for (const a of achievements) {
    it(`${a.id}: unlocks exactly when its condition holds`, () => {
      const c = cases[a.id]!;
      expect(a.check(ctx(c.hit, c.streak?.[0])), 'hit').toBe(true);
      for (const [i, miss] of c.miss.entries()) expect(a.check(ctx(miss, c.streak?.[1])), `miss #${i}`).toBe(false);
    });
  }

  it('measured achievements report progress that agrees with their check', () => {
    for (const a of achievements.filter((x) => x.measure)) {
      const c = cases[a.id]!;
      const hit = a.measure!(ctx(c.hit, c.streak?.[0]));
      expect(hit.value, a.id).toBeGreaterThanOrEqual(hit.target);
      const miss = a.measure!(ctx(c.miss[0]!, c.streak?.[1]));
      expect(miss.value, a.id).toBeLessThan(miss.target);
    }
  });

  it('reports progress the player can read', () => {
    expect(achievementById('wpm-75')!.measure!(ctx(P({ history: [T({ wpm: 52.4 })] })))).toEqual({ value: 52.4, target: 75, unit: 'wpm' });
    expect(achievementById('tests-10')!.measure!(ctx(P({ history: many(3) })))).toEqual({ value: 3, target: 10, unit: 'tests' });
    const sharp = achievementById('sharpshooter')!;
    expect(sharp.measure!(ctx(P({ history: many(4) })))).toEqual({ value: 4, target: 20, unit: 'tests played' });
    expect(sharp.measure!(ctx(P({ history: many(20, { accuracy: 96 }) })))).toEqual({ value: 96, target: 98, unit: '% average' });
    expect(achievementById('marathon-120')!.measure!(ctx(P({ history: [T({ durationMs: 60_000 })] })))).toEqual({ value: 60, target: 120, unit: 'seconds' });
  });

  it('a combo completed in the same pass unlocks too (Renaissance with the eighth path)', () => {
    const found = newlyUnlocked(ctx(P({ achievements: allButSpeed, history: [T({ wpm: 30, durationMs: 10_000 })] })));
    expect(found.map((a) => a.id)).toEqual(expect.arrayContaining(['wpm-30', 'combo-renaissance']));
  });
});

describe('rewards', () => {
  const now = new Date('2026-11-22T12:00:00Z');

  it('unlocking pays the achievement XP once, through the keyed ledger', () => {
    const first = recordResult(emptyProgress(), T(), { now });
    expect(first.unlocked.map((a) => a.id)).toContain('first-test');
    expect(first.xpAdded.find((x) => x.key === 'achievement:first-test')?.amount).toBe(TIER_XP.common);
    const second = recordResult(first.progress, T(), { now });
    expect(second.unlocked.map((a) => a.id)).not.toContain('first-test');
    expect(second.xpAdded.some((x) => x.key === 'achievement:first-test')).toBe(false);
    const keys = second.progress.xp.map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('replaying the same test or reconciling again changes nothing', () => {
    const r = T();
    const once = recordResult(emptyProgress(), r, { now });
    expect(recordResult(once.progress, r, { now }).progress).toBe(once.progress);
    const again = reconcileAchievements(once.progress, now);
    expect(again.progress).toBe(once.progress);
    expect(again.xpAdded).toEqual([]);
  });

  it('pays achievements unlocked before rewards existed exactly once, and keeps their unlock date', () => {
    const old = P({ history: [T()], achievements: { 'first-test': '2026-01-01T00:00:00.000Z' } });
    const out = reconcileAchievements(old, now);
    expect(out.unlocked.map((a) => a.id)).not.toContain('first-test');
    expect(out.progress.achievements['first-test']).toBe('2026-01-01T00:00:00.000Z');
    expect(out.xpAdded.filter((x) => x.key === 'achievement:first-test')).toHaveLength(1);
    expect(reconcileAchievements(out.progress, now).progress).toBe(out.progress);
  });

  it('never pays for ids that are not in the catalogue', () => {
    const out = reconcileAchievements(P({ achievements: { 'not-a-thing': 'x' } }), now);
    expect(out.progress.xp).toEqual([]);
  });

  it('streak achievements follow the real practice calendar', () => {
    const days = ['2026-11-20', '2026-11-21', '2026-11-22'].map((d) => T({ createdAt: `${d}T12:00:00.000Z` }));
    const out = reconcileAchievements(P({ history: days }), now);
    expect(out.unlocked.map((a) => a.id)).toContain('streak-3');
    expect(out.unlocked.map((a) => a.id)).not.toContain('streak-7');
  });

  it('a test that reveals a secret pays its reward', () => {
    const out = recordResult(emptyProgress(), T({ accuracy: 50.5 }), { now });
    expect(out.unlocked.map((a) => a.id)).toContain('secret-barely');
    expect(out.xpAdded.some((x) => x.key === 'achievement:secret-barely')).toBe(true);
    expect(out.levelAfter).toBeGreaterThanOrEqual(out.levelBefore);
  });
});

describe('server parity', () => {
  // the catalogue as the migrations build it, and the latest ft_award (20261218 adds Tongue Twister to both)
  const sql = ['20261215000000_achievement_map.sql', '20261218000000_frog_cursor.sql'].map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8')).join('\n');
  const rules = readFileSync('supabase/migrations/20261218000000_frog_cursor.sql', 'utf8');
  const rows = [...sql.matchAll(/\('([a-z0-9-]+)', '([^']+)', '([a-z]+)', '([a-z]+)', (\d+), (true|false)\)/g)].map((m) => ({
    id: m[1],
    title: m[2],
    branch: m[3],
    tier: m[4],
    xp: Number(m[5]),
    secret: m[6] === 'true',
  }));

  it('the server catalogue matches the client catalogue (ids, titles, paths, rarity, XP, secrecy)', () => {
    expect(rows).toEqual(achievements.map((a) => ({ id: a.id, title: a.title, branch: a.branch, tier: a.tier, xp: xpFor(a), secret: !!a.secret })));
  });

  it('the server has a rule for every achievement', () => {
    const start = rules.indexOf('create or replace function public.ft_award');
    const award = rules.slice(start, rules.indexOf('end $$;', start));
    for (const a of achievements) expect(award, a.id).toContain(`'${a.id}'`);
  });
});
