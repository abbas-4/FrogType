// Server-only (the leading underscore keeps Vercel from serving it as a function). Players shown on the global
// leaderboard while real players are few. They have no auth account, profile row, test result or database record;
// api/players.ts serves them only under names no real account holds. To remove them, delete this file, api/players.ts
// and the two /api/players calls in src/services/social.ts.
import { createRng, hashString } from '../src/engine/random';
import { calcAccuracy, calcWpm, round2 } from '../src/engine/metrics';
import type { LeaderboardRow, PublicProfile } from '../src/services/social';

interface Player { username: string; wpm: number; accuracy: number; avatar: string | null; bio: string | null }

const PLAYERS: Player[] = [
  // wpm is the player's typical time-60 speed and accuracy their usual keystroke accuracy; boards vary both
  { username: 'kestrel_j', wpm: 67, accuracy: 97.2, avatar: 'bird', bio: null },
  { username: 'tomwu', wpm: 62, accuracy: 95.3, avatar: 'cat', bio: 'Backend dev. Mechanical keyboard person.' },
  { username: 'nadia_r', wpm: 58, accuracy: 96.8, avatar: null, bio: null },
  { username: 'oscarb', wpm: 54, accuracy: 94.1, avatar: 'dog', bio: null },
  { username: 'liv_h', wpm: 51, accuracy: 97.6, avatar: 'rabbit', bio: 'Nursing student, working on my charting speed.' },
  { username: 'mattdee', wpm: 48, accuracy: 93.2, avatar: null, bio: null },
  { username: 'jaybird07', wpm: 46, accuracy: 95.8, avatar: 'ghost', bio: null },
  { username: 'renata_m', wpm: 44, accuracy: 96.4, avatar: 'turtle', bio: 'Thesis season. Trying to type as fast as I think.' },
  { username: 'kwame_a', wpm: 42, accuracy: 92.7, avatar: null, bio: null },
  { username: 'sunnyday22', wpm: 40, accuracy: 94.9, avatar: 'snail', bio: null },
  { username: 'pete_k', wpm: 38, accuracy: 91.8, avatar: null, bio: null },
  { username: 'fernando_g', wpm: 36, accuracy: 95.2, avatar: 'panda', bio: 'Unlearning twenty years of two-finger typing.' },
  { username: 'mollyp', wpm: 33, accuracy: 93.5, avatar: null, bio: null },
  { username: 'gus_t', wpm: 30, accuracy: 90.9, avatar: 'frog', bio: null },
  { username: 'hiro2009', wpm: 27, accuracy: 92.1, avatar: null, bio: 'learning to touch type for school' },
  { username: 'bea_writes', wpm: 24, accuracy: 91.4, avatar: 'squirrel', bio: null },
];

export const BOARDS = [
  ['time', 15], ['time', 30], ['time', 60], ['time', 120],
  ['words', 10], ['words', 25], ['words', 50], ['words', 100],
] as const;

/** Short tests run a little faster than long ones. */
const BOARD_PACE: Record<string, number> = {
  'time-15': 1.06, 'time-30': 1.03, 'time-60': 1, 'time-120': 0.97,
  'words-10': 1.05, 'words-25': 1.03, 'words-50': 1, 'words-100': 0.97,
};

/**
 * FrogType's public launch: the first day other people used it. Evidence, checked 2026-12-08: the owner's account was
 * created 2026-11-23 22:18 UTC on frogtype.vercel.app, the first outside sign-ups followed at 23:17 UTC that night and
 * 02:10 UTC on the 24th, and the first outside result at 02:12 UTC on the 24th. The frogtype.me domain came later
 * (registered 2026-11-27 02:22 UTC per WHOIS; first Wayback snapshot 02:31 UTC). There is no deployment record to
 * date the first public deploy more exactly, so no seeded player joins or plays before 24 Nov 2026.
 */
export const LAUNCH_MS = Date.parse('2026-11-24T00:00:00Z');
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** A player's fixed history: join day after launch, how many days they kept playing, how much they practise. */
function history(u: Player) {
  const r = createRng(hashString(u.username));
  const joinDay = Math.floor(r() ** 2 * 16); // most joined in the first days
  const activeDays = 2 + Math.floor(r() * 24);
  return { joined: LAUNCH_MS + joinDay * DAY_MS + 13 * HOUR_MS + Math.floor(r() * 3 * HOUR_MS), joinDay, activeDays, perDay: 1.5 + r() * 7, r };
}

/** The player's best result on one board as of `now`, or null if they have not played it (yet). */
function boardRow(u: Player, mode: 'time' | 'words', mode2: number, now: number): LeaderboardRow | null {
  const { joinDay, activeDays } = history(u);
  const board = `${mode}-${mode2}`;
  const rng = createRng(hashString(`${u.username}:${board}`));
  if (rng() < (mode2 >= 100 && u.wpm < 35 ? 0.5 : 0.15)) return null; // not everyone plays every board; beginners skip long ones
  const target = u.wpm * (BOARD_PACE[board] ?? 1) * (0.96 + rng() * 0.08);
  const accuracy = Math.min(99.4, u.accuracy + (rng() - 0.5) * 2.6) / 100;
  // Same arithmetic as a real test: wpm from correct chars over elapsed time, accuracy from whole keystrokes.
  const chars = mode === 'time' ? Math.round((target * 5 * mode2) / 60) : Math.round(mode2 * (5.1 + rng() * 0.6)) - 1;
  const duration_ms = mode === 'time' ? mode2 * 1000 : Math.round((chars / 5 / target) * 60_000);
  const keystrokes = Math.round(chars / accuracy);
  // 16:00 UTC onward: daytime in Europe and the Americas, after the player joined (13:00-16:00 UTC that day)
  const created = LAUNCH_MS + (joinDay + Math.floor(rng() * activeDays)) * DAY_MS + 16 * HOUR_MS + Math.floor(rng() * 10 * HOUR_MS);
  if (created > now) return null;
  return {
    rank: 0, username: u.username, wpm: calcWpm(chars, duration_ms), accuracy: calcAccuracy(chars, keystrokes),
    mode, mode2, duration_ms, created_at: new Date(created).toISOString(),
  };
}

/** Every player's row for one board, in the server's order (wpm desc, then oldest first). Ranks are set by the merge. */
export function seededRows(mode: 'time' | 'words', mode2: number, now = Date.now()): LeaderboardRow[] {
  return PLAYERS.flatMap((u) => boardRow(u, mode, mode2, now) ?? [])
    .sort((a, b) => b.wpm - a.wpm || a.created_at.localeCompare(b.created_at));
}

export const isSeededName = (name: string) => PLAYERS.some((u) => u.username.toLowerCase() === name.toLowerCase());

/** The player's public profile as of `now`, in get_public_profile's shape; null for unknown names or before they joined. */
export function seededProfile(name: string, now = Date.now()): PublicProfile | null {
  const u = PLAYERS.find((p) => p.username.toLowerCase() === name.toLowerCase());
  if (!u) return null;
  const { joined, activeDays, perDay, r } = history(u);
  if (joined > now) return null;
  const rows = BOARDS.flatMap(([mode, mode2]) => boardRow(u, mode, mode2, now) ?? []);
  const days = Math.max(0, Math.min(now, joined + activeDays * DAY_MS) - joined) / DAY_MS;
  const stillActive = joined + activeDays * DAY_MS > now;
  const tests = rows.length + Math.floor(days * perDay);
  const best = rows.length ? Math.max(...rows.map((x) => x.wpm)) : round2(u.wpm * 0.9);
  const avgAccuracy = round2(u.accuracy - 0.4 - r() * 0.8);
  const streak = stillActive ? 1 + Math.floor(r() * Math.min(days, 9)) : 0;
  const longest = Math.max(streak, Math.floor(days * (0.3 + r() * 0.5)));
  const lessons = r() < 0.55 ? 1 + Math.floor(r() * Math.min(4, tests / 6)) : 0;
  const dailies = Math.min(Math.floor(days) + 1, r() < 0.5 ? 1 + Math.floor(r() * days * 0.4) : 0);
  const perfect = u.accuracy >= 94 && tests >= 20 && r() < 0.35;
  const achievements = [
    ['all-lessons', false], ['daily-7', dailies >= 7], ['daily-champion', dailies >= 1], ['first-lesson', lessons > 0],
    ['first-test', tests >= 1], ['perfect', perfect], ['streak-30', longest >= 30], ['streak-7', longest >= 7],
    ['tests-10', tests >= 10], ['tests-100', tests >= 100], ['wpm-100', best >= 100], ['wpm-50', best >= 50], ['wpm-75', best >= 75],
  ].flatMap(([id, has]) => (has ? [id as string] : [])).sort();
  // xpForTest (src/domain/progression.ts) at a typical ~20 s test, plus a personal best per board, lessons, dailies, streak days
  const perTest = 5 + u.wpm * 0.35 * ((avgAccuracy - 50) / 50);
  const total_xp = Math.round(tests * perTest) + rows.length * 25 + lessons * 50 + dailies * 100 + Math.min(longest, 7) * 10;
  return {
    username: u.username, avatar: u.avatar, bio: u.bio, created_at: new Date(joined).toISOString(), total_xp,
    best_wpm: best, avg_accuracy: avgAccuracy, total_tests: tests, achievements, current_streak: streak,
  };
}
