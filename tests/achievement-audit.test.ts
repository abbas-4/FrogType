// Regression tests for the achievement review findings: key-mashing secrets, cumulative totals beyond the history cap,
// guest persistence, sync without double counting, offline practice and comebacks, and personal-best parity.
import { describe, expect, it } from 'vitest';
import { achievementById, isBarelyAfloat, isMirror, newlyUnlocked, practiceTotals } from '../src/domain/achievements';
import { recordResult, HISTORY_LIMIT } from '../src/domain/recordResult';
import { engineReducer, finalStats, initEngine, type EngineState } from '../src/engine/core';
import { createRng } from '../src/engine/random';
import { getWordList } from '../src/data/wordlists';
import { emptyProgress, loadProgress, sanitizeProgress, saveProgress } from '../src/persistence/storage';
import { mergeSnapshot, type CloudSnapshot } from '../src/services/cloud';
import type { Progress, TestResult } from '../src/types';
import { makeResult } from './fixtures';

const now = new Date('2026-12-15T12:00:00Z');
const ctx = (progress: Progress) => ({ progress, longestStreak: 0 });
const ids = (p: Progress) => newlyUnlocked(ctx(p)).map((a) => a.id);

/** Someone hammering random keys (and the space bar) through a real test, as the typing engine scores it. */
function mashTest(seed: number, limit: { kind: 'time'; seconds: number } | { kind: 'words' }): TestResult {
  const rnd = createRng(seed);
  const list = getWordList('english', 'normal');
  const words = Array.from({ length: 120 }, () => list[Math.floor(rnd() * list.length)]!);
  let s: EngineState = initEngine(limit.kind === 'words' ? words.slice(0, 25) : words, limit);
  let t = 1000;
  const end = limit.kind === 'time' ? t + limit.seconds * 1000 : t + 120_000;
  let nextTick = t + 1000;
  while (t < end && s.finishedAt === null) {
    t += 40 + rnd() * 160;
    while (nextTick <= t) {
      s = engineReducer(s, { type: 'tick', now: nextTick });
      nextTick += 1000;
    }
    const r = rnd();
    s = engineReducer(s, r < 0.17 ? { type: 'space', now: t } : { type: 'char', char: String.fromCharCode(97 + Math.floor(rnd() * 26)), now: t });
  }
  if (s.finishedAt === null) s = engineReducer(s, limit.kind === 'time' ? { type: 'timeout' } : { type: 'finish', now: t });
  const f = finalStats(s);
  return makeResult({
    mode: limit.kind,
    mode2: limit.kind === 'time' ? limit.seconds : 25,
    wpm: f.wpm,
    raw: f.raw,
    accuracy: f.accuracy,
    consistency: f.consistency,
    chars: f.chars,
    durationMs: Math.round(f.durationMs),
    valid: f.valid,
  });
}

describe('random typing never reveals Mirror Pond or Barely Afloat', () => {
  const limits = [{ kind: 'time', seconds: 15 }, { kind: 'time', seconds: 30 }, { kind: 'time', seconds: 60 }, { kind: 'words' }] as const;
  const tests = limits.flatMap((limit, li) => Array.from({ length: 60 }, (_, i) => mashTest(1000 * li + i + 1, limit)));

  it('the simulated mashing produces valid, saved tests (the check is not vacuous)', () => {
    expect(tests.filter((t) => t.valid).length).toBeGreaterThan(tests.length * 0.9);
    expect(Math.max(...tests.map((t) => t.accuracy))).toBeLessThan(20);
  });

  it('no mashed test meets either rule, alone or all together', () => {
    for (const t of tests) {
      expect(isMirror(t), JSON.stringify({ wpm: t.wpm, acc: t.accuracy })).toBe(false);
      expect(isBarelyAfloat(t)).toBe(false);
    }
    let p = emptyProgress();
    for (const t of tests) p = recordResult(p, t, { now }).progress;
    expect(Object.keys(p.achievements)).not.toContain('secret-mirror');
    expect(Object.keys(p.achievements)).not.toContain('secret-barely');
  });

  it('a real attempt at the right numbers still counts', () => {
    expect(isMirror(makeResult({ wpm: 72.4, accuracy: 72.9 }))).toBe(true);
    expect(isBarelyAfloat(makeResult({ accuracy: 50.3 }))).toBe(true);
  });
});

describe('Deep Water and other cumulative goals', () => {
  it('keeps counting after old tests leave the 1,000-test history', { timeout: 20_000 }, () => {
    let p = emptyProgress();
    for (let i = 0; i < 1200; i++) p = recordResult(p, makeResult({ durationMs: 15_000 }), { now }).progress;
    expect(p.history).toHaveLength(HISTORY_LIMIT);
    expect(p.totals).toEqual({ tests: 1200, ms: 1200 * 15_000 }); // 300 minutes: only reachable with running totals
    expect(p.achievements['time-5h']).toBeDefined();
    expect(p.achievements['tests-500']).toBeDefined();
    expect(achievementById('time-5h')!.measure!(ctx(p)).value).toBe(300);
  });

  it('invalid and replayed tests add nothing', () => {
    const t = makeResult({ durationMs: 30_000 });
    const once = recordResult(emptyProgress(), t, { now }).progress;
    expect(recordResult(once, t, { now }).progress.totals).toEqual({ tests: 1, ms: 30_000 });
    expect(recordResult(once, makeResult({ valid: false }), { now }).progress.totals).toEqual({ tests: 1, ms: 30_000 });
  });
});

describe('guest progress persists', () => {
  it('totals survive a save and reload, and older saves start from their history', () => {
    let p = emptyProgress();
    for (let i = 0; i < 3; i++) p = recordResult(p, makeResult({ durationMs: 60_000 }), { now }).progress;
    saveProgress({ ...p, totals: { tests: 2400, ms: 9_000_000 } });
    expect(loadProgress().totals).toEqual({ tests: 2400, ms: 9_000_000 });

    const legacy = JSON.parse(JSON.stringify(p)) as Record<string, unknown>;
    delete legacy.totals; // saved before running totals existed
    expect(sanitizeProgress(legacy).totals).toEqual({ tests: 3, ms: 180_000 });
    expect(sanitizeProgress({ ...legacy, totals: { tests: -1, ms: 'x' } }).totals).toEqual({ tests: 3, ms: 180_000 });
  });

  it('keeps what the server last said, and drops anything malformed', () => {
    const p = sanitizeProgress({ ...emptyProgress(), cloud: { tests: 9, ms: 90_000, achievements: { 'first-test': true, bad: 'yes' } } });
    expect(p.cloud).toEqual({ tests: 9, ms: 90_000, achievements: { 'first-test': true } });
    expect(sanitizeProgress({ ...emptyProgress(), cloud: { tests: 'many' } }).cloud).toBeUndefined();
  });
});

describe('signed in: totals across devices without double counting', () => {
  const snapshot = (over: Partial<CloudSnapshot> = {}): CloudSnapshot => ({ tests: [], xp: [], achievements: {}, lessons: {}, daily: {}, ...over });

  it('uses the account total plus uploads still waiting, or this device if it knows more', () => {
    const waiting = [makeResult({ durationMs: 60_000 }), makeResult({ durationMs: 60_000 })];
    const p: Progress = { ...emptyProgress(), history: waiting, pendingSync: waiting.map((t) => t.id), totals: { tests: 5, ms: 300_000 } };
    expect(practiceTotals(p)).toEqual({ tests: 5, ms: 300_000 }); // never synced: this device only
    const synced = { ...p, cloud: { tests: 40, ms: 2_400_000, achievements: {} } };
    expect(practiceTotals(synced)).toEqual({ tests: 42, ms: 2_520_000 }); // other devices + the two waiting here
    expect(practiceTotals({ ...synced, cloud: { tests: 1, ms: 1, achievements: {} } })).toEqual({ tests: 5, ms: 300_000 });
  });

  it('merging cloud history never adds to the totals, and repeated syncs change nothing', () => {
    const local: Progress = { ...emptyProgress(), totals: { tests: 2, ms: 60_000 } };
    const server = { tests: 7, ms: 210_000, achievements: { 'first-test': true, 'first-lesson': false } };
    const cloud = snapshot({ tests: [makeResult(), makeResult()], server });
    const once = mergeSnapshot(local, cloud);
    const twice = mergeSnapshot(once, cloud);
    expect(once.totals).toEqual(local.totals);
    expect(once.cloud).toEqual(server);
    expect(practiceTotals(twice)).toEqual({ tests: 7, ms: 210_000 });
  });

  it('a guest snapshot merged into an account does not pose as the server', () => {
    const local: Progress = { ...emptyProgress(), cloud: { tests: 3, ms: 3, achievements: {} } };
    expect(mergeSnapshot(local, snapshot({ tests: [makeResult()] })).cloud).toEqual(local.cloud);
  });
});

describe('offline practice and comebacks', () => {
  it('a month of daily offline practice synced at once is not a comeback', () => {
    const days = Array.from({ length: 35 }, (_, i) => makeResult({ createdAt: new Date(Date.UTC(2026, 10, 1 + i, 9)).toISOString() }));
    expect(ids({ ...emptyProgress(), history: days })).not.toContain('secret-comeback');
  });

  it('a real month away is', () => {
    const away = [makeResult({ createdAt: '2026-10-01T23:30:00.000Z' }), makeResult({ createdAt: '2026-10-31T00:30:00.000Z' })];
    expect(ids({ ...emptyProgress(), history: away })).toContain('secret-comeback');
  });
});

describe('personal bests match the server', () => {
  it('count only when at least 1 WPM better on the same board', () => {
    const first = recordResult(emptyProgress(), makeResult({ wpm: 60 }), { now });
    expect(recordResult(first.progress, makeResult({ wpm: 60.99 }), { now }).personalBest).toBe(false);
    expect(recordResult(first.progress, makeResult({ wpm: 61 }), { now }).personalBest).toBe(true);
  });
});
