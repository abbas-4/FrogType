import { describe, expect, it } from 'vitest';
import { seededRows, withSeededRows } from '../src/data/seededLeaderboard';
import type { LeaderboardRow } from '../src/services/social';

const NOW = Date.parse('2026-11-28T12:00:00Z');
const BOARDS = [['time', 15], ['time', 30], ['time', 60], ['time', 120], ['words', 10], ['words', 25], ['words', 50], ['words', 100]] as const;
const real = (username: string, wpm: number): LeaderboardRow => ({
  rank: 0, username, wpm, accuracy: 96, mode: 'time', mode2: 60, duration_ms: 60_000, created_at: '2026-11-27T10:00:00Z',
});

describe('seeded leaderboard rows', () => {
  it('fill every board with flagged, plausible, deterministic results', () => {
    for (const [mode, mode2] of BOARDS) {
      const rows = seededRows(mode, mode2, NOW);
      expect(rows.length).toBeGreaterThanOrEqual(8);
      expect(rows.length).toBeLessThanOrEqual(15);
      expect(seededRows(mode, mode2, NOW)).toEqual(rows);
      for (const r of rows) {
        expect(r).toMatchObject({ seeded: true, mode, mode2 });
        expect(r.username).toMatch(/^[A-Za-z0-9_]{3,20}$/); // same rule as real usernames
        expect(r.wpm).toBeGreaterThan(25);
        expect(r.wpm).toBeLessThan(150);
        expect(r.accuracy).toBeLessThanOrEqual(100);
        expect(r.accuracy).toBeGreaterThan(85);
        expect(Date.parse(r.created_at)).toBeLessThan(NOW);
      }
    }
  });

  it('keeps most players average and only a couple very fast', () => {
    const wpms = seededRows('time', 60, NOW).map((r) => r.wpm);
    expect(wpms.filter((w) => w >= 110).length).toBeLessThanOrEqual(2);
    expect(wpms.filter((w) => w < 75).length).toBeGreaterThan(wpms.length / 2);
  });

  it('merges with real rows by wpm, real first on ties, re-ranked and capped', () => {
    const top = seededRows('time', 60, NOW)[0]!;
    const merged = withSeededRows([real('speedy', 200), real('tied', top.wpm), real('slow', 10)], 'time', 60, 50, NOW);
    expect(merged.map((r) => r.rank)).toEqual(merged.map((_, i) => i + 1));
    expect(merged[0]!.username).toBe('speedy');
    expect(merged.at(-1)?.username).toBe('slow');
    const tied = merged.findIndex((r) => r.username === 'tied');
    expect(merged[tied + 1]!.wpm).toBeLessThanOrEqual(top.wpm);
    expect(merged.slice(0, tied).every((r) => r.wpm > top.wpm || !r.seeded)).toBe(true);

    const full = Array.from({ length: 50 }, (_, i) => real(`player${i}`, 300 - i));
    expect(withSeededRows(full, 'time', 60, 50, NOW).some((r) => r.seeded)).toBe(false); // real players push seeds off the board
  });

  it('drops a seeded name a real player already uses (any case)', () => {
    const name = seededRows('time', 60, NOW)[0]!.username;
    const merged = withSeededRows([real(name.toUpperCase(), 50)], 'time', 60, 50, NOW);
    expect(merged.filter((r) => r.username.toLowerCase() === name).length).toBe(1);
    expect(merged.find((r) => r.username.toLowerCase() === name)?.seeded).toBeUndefined();
  });
});
