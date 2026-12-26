import type { LeaderboardRow } from '../services/social';

/** FT-01: the standard English boards, the only configurations that can rank. */
export const RANKED: Record<'time' | 'words', number[]> = { time: [15, 30, 60, 120], words: [10, 25, 50, 100] };

export function onRankedBoard(t: { mode: string; mode2: number; language: string; difficulty: string; punctuation: boolean; numbers: boolean }) {
  return (t.mode === 'time' || t.mode === 'words') && t.language === 'english' && t.difficulty === 'normal' && !t.punctuation && !t.numbers && RANKED[t.mode].includes(t.mode2);
}

/** submit_test ranks a verified result only from this accuracy up. */
export const RANKED_ACCURACY = 75;

export interface Placement {
  rank: number;
  above?: LeaderboardRow;
  below?: LeaderboardRow;
}

/**
 * Where a new result would sit on a board listed in the server's order (wpm desc, oldest first): it goes below every
 * equal speed. Null when the list is cut off at `size` rows above it, because its rank is then unknown and never guessed.
 */
export function placeOnBoard(rows: LeaderboardRow[], wpm: number, size: number): Placement | null {
  const i = rows.filter((r) => Number(r.wpm) >= wpm).length;
  if (i === rows.length && rows.length >= size) return null;
  return { rank: i + 1, above: rows[i - 1], below: rows[i] };
}

export type SpotlightTheme = 'day' | 'golden' | 'night';

/** The visitor's own clock: day 6:00–16:59, golden hour 17:00–19:59, night 20:00–5:59. An unreadable clock gets day. */
export function spotlightTheme(now = new Date()): SpotlightTheme {
  const h = now.getHours();
  if (!Number.isFinite(h)) return 'day';
  return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'golden' : 'night';
}
