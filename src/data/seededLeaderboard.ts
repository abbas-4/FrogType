import { createRng, hashString } from '../engine/random';
import type { LeaderboardRow } from '../services/social';

/**
 * Demo entries shown on the global leaderboard while real players are few. They exist only in this file: no auth
 * account, profile, test result or database row. Rows carry `seeded: true`. To remove them, delete this file and the
 * `withSeededRows` call in services/social.ts.
 */
const SEEDED_USERS: { username: string; wpm: number; accuracy: number }[] = [
  // wpm is the user's typical time-60 speed; other boards scale it (see BOARD_PACE)
  { username: 'tomasz_w', wpm: 127, accuracy: 97.8 },
  { username: 'nightowl42', wpm: 112, accuracy: 96.4 },
  { username: 'hannahlee', wpm: 94, accuracy: 97.1 },
  { username: 'jrod_88', wpm: 86, accuracy: 93.9 },
  { username: 'mira_k', wpm: 79, accuracy: 98.2 },
  { username: 'bens0n', wpm: 72, accuracy: 95.0 },
  { username: 'lucasf', wpm: 68, accuracy: 92.6 },
  { username: 'priyanka27', wpm: 64, accuracy: 96.3 },
  { username: 'quietkeys', wpm: 61, accuracy: 97.4 },
  { username: 'sam_ortiz', wpm: 57, accuracy: 91.8 },
  { username: 'elliot_p', wpm: 53, accuracy: 94.5 },
  { username: 'coffeeandcode', wpm: 49, accuracy: 90.9 },
  { username: 'dani_r', wpm: 45, accuracy: 95.6 },
  { username: 'marcus2004', wpm: 40, accuracy: 89.7 },
  { username: 'wrenn', wpm: 34, accuracy: 93.2 },
];

/** Short tests run faster than long ones. */
const BOARD_PACE: Record<string, number> = {
  'time-15': 1.08, 'time-30': 1.04, 'time-60': 1, 'time-120': 0.96,
  'words-10': 1.1, 'words-25': 1.05, 'words-50': 1.01, 'words-100': 0.97,
};

const DAY_MS = 86_400_000;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Deterministic per user and board, so the same board shows the same seeded results on every load. */
export function seededRows(mode: 'time' | 'words', mode2: number, now = Date.now()): LeaderboardRow[] {
  const board = `${mode}-${mode2}`;
  return SEEDED_USERS.flatMap((u) => {
    const rng = createRng(hashString(`${u.username}:${board}`));
    if (rng() < 0.15) return []; // not everyone has played every board
    const wpm = round1(u.wpm * (BOARD_PACE[board] ?? 1) * (0.95 + rng() * 0.1));
    const accuracy = round1(Math.min(100, u.accuracy + (rng() - 0.5) * 2.5));
    const duration_ms = mode === 'time' ? mode2 * 1000 : Math.round((mode2 * 60_000) / wpm);
    const created_at = new Date(now - Math.floor(1 + rng() * 60) * DAY_MS - Math.floor(rng() * DAY_MS)).toISOString();
    return [{ rank: 0, username: u.username, wpm, accuracy, mode, mode2, duration_ms, created_at, seeded: true }];
  });
}

/**
 * Merges seeded rows into real ones with the server's ordering (wpm desc, then oldest first); real rows win ties.
 * A seeded name that a real row already uses is dropped.
 */
export function withSeededRows(real: LeaderboardRow[], mode: 'time' | 'words', mode2: number, limit = 50, now = Date.now()): LeaderboardRow[] {
  const taken = new Set(real.map((r) => r.username.toLowerCase()));
  return [...real, ...seededRows(mode, mode2, now).filter((s) => !taken.has(s.username.toLowerCase()))]
    .sort((a, b) => Number(b.wpm) - Number(a.wpm) || Number(!!a.seeded) - Number(!!b.seeded) || a.created_at.localeCompare(b.created_at))
    .slice(0, limit)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
