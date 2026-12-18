// Client/server parity for achievements: the same stored tests go through the app's recordResult and through the
// database's ft_award, and both must unlock the same achievements. Plus account-wide practice totals without double
// counting, and the public profile response as an anonymous visitor receives it.
import { describe, expect, it } from 'vitest';
import { achievements, practiceTotals } from '../src/domain/achievements';
import { recordResult } from '../src/domain/recordResult';
import { emptyProgress } from '../src/persistence/storage';
import { mergeSnapshot, pullCloud, submitTest, syncProgress, toPayload } from '../src/services/cloud';
import type { Progress, TestMode, TestResult } from '../src/types';
import { anon, newUser, psql } from './helpers';

/** Achievements that rest on tests alone (lessons, dailies and Renaissance depend on other records). */
const TEST_RULES = achievements.filter((a) => !['learning', 'daily'].includes(a.branch) && a.id !== 'combo-renaissance').map((a) => a.id);

const DAY = 86_400_000;
const start = Date.UTC(2026, 6, 1, 12); // noon UTC: the same calendar day for the client's local streaks and the server's UTC ones
let seq = 0;
function t(day: number, over: Partial<TestResult> = {}): TestResult {
  const wpm = over.wpm ?? 60;
  const durationMs = over.durationMs ?? 30_000;
  return {
    id: crypto.randomUUID(),
    createdAt: new Date(start + day * DAY + seq++ * 60_000).toISOString(),
    mode: 'time', mode2: 30, wpm, raw: wpm + 1, accuracy: 96, consistency: 75,
    chars: { correct: Math.round((wpm * 5 * durationMs) / 60_000), incorrect: 4, extra: 0, missed: 0 },
    durationMs, wordsTyped: 20, language: 'english', punctuation: false, numbers: false, difficulty: 'normal',
    samples: [], charStats: {}, bigramErrors: {}, valid: true,
    ...over,
  };
}
const mode = (m: TestMode, day: number) => t(day, { mode: m, mode2: m === 'words' ? 25 : 30 });

const scenarios: Record<string, TestResult[]> = {
  'key-mashing, then the real secrets and records': [
    t(0, { wpm: 0, accuracy: 0, chars: { correct: 0, incorrect: 80, extra: 0, missed: 0 } }),
    t(0, { wpm: 1.2, accuracy: 3.1, chars: { correct: 2, incorrect: 60, extra: 0, missed: 0 } }),
    t(0, { wpm: 9, accuracy: 50.5, chars: { correct: 30, incorrect: 29, extra: 0, missed: 0 } }),
    t(0, { wpm: 15, accuracy: 15.5 }),
    t(1, { wpm: 72.4, accuracy: 72.9 }),
    t(1, { wpm: 30, accuracy: 50.6 }),
    ...Array.from({ length: 5 }, () => t(2, { wpm: 52, accuracy: 100, chars: { correct: 260, incorrect: 0, extra: 0, missed: 0 } })),
    t(2, { wpm: 64, accuracy: 98.5, consistency: 85, durationMs: 120_000 }),
  ],
  'personal bests, a leap and a month away': [
    t(0, { wpm: 50 }), t(0, { wpm: 50.9 }), t(0, { wpm: 51.5 }), t(1, { wpm: 62 }), t(1, { wpm: 63 }), t(1, { wpm: 70, mode2: 60, durationMs: 60_000 }),
    t(40, { wpm: 64 }), t(41, { wpm: 65 }), t(42, { wpm: 66 }),
    ...Array.from({ length: 10 }, (_, i) => t(43, { wpm: 67 + i })), // ten more personal bests, past 75 WPM
  ],
  'volume, streaks and steady accuracy': Array.from({ length: 130 }, (_, i) => t(Math.floor(i / 20), { wpm: 40 + (i % 7), accuracy: 98 + (i % 3) * 0.5, durationMs: 30_000 })),
  'Frog Cursor: only a real attempt typed with it on': [
    t(0, { frogCursor: true, mode: 'words', mode2: 25, durationMs: 9_000 }), // under 10 seconds
    t(0, { frogCursor: true, wpm: 1.2, accuracy: 3.1, chars: { correct: 2, incorrect: 60, extra: 0, missed: 0 } }), // mashing
    t(0),
    t(1, { frogCursor: true }),
  ],
  'every mode and language': [
    ...(['time', 'words', 'custom', 'zen', 'lesson', 'daily'] as const).map((m) => mode(m, 0)),
    t(1, { language: 'spanish' }), t(1, { language: 'german' }),
  ],
};

function clientUnlocks(tests: TestResult[]) {
  let p: Progress = emptyProgress();
  for (const r of tests) p = recordResult(p, r, { now: new Date(Date.parse(r.createdAt) + 1000) }).progress;
  return Object.keys(p.achievements).filter((id) => TEST_RULES.includes(id)).sort();
}

const lit = (v: string | number | boolean) => (typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(v));
function serverUnlocks(user: string, tests: TestResult[]) {
  const rows = tests.map((r) =>
    `(${[r.id, user, r.createdAt, r.createdAt, r.mode, r.mode2, r.wpm, r.raw, r.accuracy, r.consistency, JSON.stringify(r.chars), r.durationMs, r.wordsTyped, r.language, r.punctuation, r.numbers, r.difficulty, true, r.frogCursor === true]
      .map(lit).join(', ')})`,
  );
  // stored as the server stores replayed tests (verified; submitted when typed), then awarded
  psql(`insert into public.typing_tests (id, user_id, created_at, submitted_at, mode, mode2, wpm, raw, accuracy, consistency, chars, duration_ms,
    words_typed, language, punctuation, numbers, difficulty, verified, frog_cursor) values ${rows.join(', ')}; select public.ft_award('${user}');`);
  return psql(`select achievement_id from public.user_achievements where user_id = '${user}' order by 1`).split('\n').filter((id) => TEST_RULES.includes(id)).sort();
}

describe('client and server unlock the same achievements from the same tests', () => {
  for (const [name, tests] of Object.entries(scenarios)) {
    it(name, async () => {
      const u = await newUser();
      const client = clientUnlocks(tests);
      expect(client.length).toBeGreaterThan(0);
      expect(serverUnlocks(u.id, tests)).toEqual(client);
    });
  }

  it('the scenarios between them exercise every test-based rule', () => {
    const covered = new Set(Object.values(scenarios).flatMap(clientUnlocks));
    expect(TEST_RULES.filter((id) => !covered.has(id) && !['tests-500', 'time-5h', 'streak-7', 'streak-30', 'wpm-100', 'wpm-125'] /* same rules at larger numbers */.includes(id))).toEqual([]);
  });
});

describe('practice totals', () => {
  it('count every stored test once, however often a result is retried or progress synced', async () => {
    const u = await newUser();
    const words = { mode: 'words', mode2: 25 } as const; // any duration is plausible for a word-count test
    const tests = [t(0, { ...words, durationMs: 30_000 }), t(0, { ...words, durationMs: 60_000 }), t(1, { ...words, durationMs: 15_000 })];
    for (const r of tests) {
      for (let i = 0; i < 2; i++) expect((await u.c.rpc('submit_test', { payload: toPayload(r) })).error?.message).toBeUndefined(); // a retried upload
    }
    for (let i = 0; i < 2; i++) expect((await u.c.rpc('sync_progress')).error).toBeNull();
    const { data, error } = await u.c.rpc('practice_totals');
    expect(error).toBeNull();
    expect(data).toEqual({ tests: 3, ms: 105_000 });

    // what the app then shows: the account's totals, plus only uploads still waiting on this device
    const waiting = t(2, { durationMs: 20_000 });
    const device: Progress = { ...emptyProgress(), history: [...tests, waiting], pendingSync: [waiting.id], totals: { tests: 4, ms: 125_000 }, cloud: { ...data, achievements: {} } };
    expect(practiceTotals(device)).toEqual({ tests: 4, ms: 125_000 });
    expect((await anon().rpc('practice_totals')).error).not.toBeNull();
  });
});

describe('public profile response', () => {
  it('names no secret to an anonymous visitor, and lists it for its owner', async () => {
    const u = await newUser({ public_profile: true });
    serverUnlocks(u.id, [t(0, { wpm: 72.4, accuracy: 72.9 })]);
    expect(psql(`select verified from public.user_achievements where user_id = '${u.id}' and achievement_id = 'secret-mirror'`)).toBe('t');
    const { data: pub } = await anon().rpc('get_public_profile', { p_username: u.username });
    expect(pub.achievements).toContain('first-test');
    const body = JSON.stringify(pub);
    for (const s of achievements.filter((a) => a.secret)) for (const leak of [s.id, s.title]) expect(body).not.toContain(leak);
    expect((await u.c.rpc('get_public_profile', { p_username: u.username })).data.achievements).toContain('secret-mirror');
  });
});

describe('sync against a server without practice_totals (frontend deployed before migration 20261216)', () => {
  /** Imitates that server on the local stack: the function is renamed away, PostgREST reloads, and both are undone after. */
  async function withoutPracticeTotals(run: () => Promise<void>) {
    psql(`alter function public.practice_totals() rename to practice_totals_hidden; notify pgrst, 'reload schema';`);
    try {
      await new Promise((r) => setTimeout(r, 1500)); // let PostgREST pick up the reload
      await run();
    } finally {
      psql(`alter function public.practice_totals_hidden() rename to practice_totals; notify pgrst, 'reload schema';`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  it('still uploads queued offline results, pulls the account and keeps this device\'s totals', async () => {
    const u = await newUser();
    const words = { mode: 'words', mode2: 25 } as const;
    const offline = [t(0, { ...words, durationMs: 40_000 }), t(0, { ...words, durationMs: 20_000 })]; // typed while offline
    const local: Progress = { ...emptyProgress(), history: offline, pendingSync: offline.map((r) => r.id), totals: { tests: 2, ms: 60_000 } };

    await withoutPracticeTotals(async () => {
      expect((await u.c.rpc('practice_totals')).error?.code).toBe('PGRST202'); // the reported error, from real PostgREST
      for (const r of offline) await submitTest(r, u.c); // the same steps as syncNow
      await syncProgress(u.c);
      const cloud = await pullCloud(u.id, u.c);
      expect(cloud.tests.map((r) => r.id).sort()).toEqual(offline.map((r) => r.id).sort());
      const onServer = new Set(cloud.tests.map((r) => r.id));
      const merged = mergeSnapshot({ ...local, pendingSync: local.pendingSync.filter((id) => !onServer.has(id)) }, cloud);
      expect(merged.pendingSync).toEqual([]);
      expect(merged.history).toHaveLength(2); // no duplicates from the merge
      expect(practiceTotals(merged)).toEqual({ tests: 2, ms: 60_000 }); // this device's count, not zero and not doubled
    });

    // once the migration is there, the next sync reads the account's totals: the same tests, counted once
    const cloud = await pullCloud(u.id, u.c);
    expect(cloud.server).toMatchObject({ tests: 2, ms: 60_000 });
    expect(practiceTotals(mergeSnapshot({ ...local, pendingSync: [] }, cloud))).toEqual({ tests: 2, ms: 60_000 });
  });

  it('any other practice_totals error still fails the sync instead of being ignored', async () => {
    const u = await newUser();
    psql(`revoke execute on function public.practice_totals() from authenticated;`);
    try {
      await expect(pullCloud(u.id, u.c)).rejects.toMatchObject({ code: '42501' });
    } finally {
      psql(`grant execute on function public.practice_totals() to authenticated;`);
    }
  });
});
