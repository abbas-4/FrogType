import type { Progress, TestResult } from '../types';
import { lessons } from './lessons';

export interface AchievementContext {
  progress: Progress;
  currentStreak: number;
  longestStreak: number;
}

/** The eight paths on the achievement map, plus the bridges between them and the secrets hidden around it. */
export type Branch = 'speed' | 'precision' | 'milestones' | 'records' | 'learning' | 'daily' | 'streak' | 'endurance' | 'combo' | 'secret';
export type Tier = 'common' | 'rare' | 'epic' | 'legendary';

/** XP paid once per achievement, through the same keyed ledger as every other reward (key `achievement:<id>`). */
export const TIER_XP: Record<Tier, number> = { common: 25, rare: 75, epic: 150, legendary: 300 };

export const BRANCHES: { id: Exclude<Branch, 'combo' | 'secret'>; title: string }[] = [
  { id: 'speed', title: 'Speed' },
  { id: 'precision', title: 'Precision' },
  { id: 'milestones', title: 'Milestones' },
  { id: 'records', title: 'Records' },
  { id: 'learning', title: 'Learning' },
  { id: 'daily', title: 'Daily' },
  { id: 'streak', title: 'Streaks' },
  { id: 'endurance', title: 'Endurance' },
];

export type AchievementIconKey =
  | 'doc-check' | 'docs-10' | 'trophy-100' | 'speed-30' | 'speed-50' | 'speed-75' | 'speed-100' | 'speed-125' | 'target-check'
  | 'flame-7' | 'calendar-30' | 'crown' | 'calendar-check' | 'book' | 'diploma'
  | 'activity' | 'crosshair' | 'mountain' | 'timer' | 'hourglass' | 'waves' | 'sprout' | 'sun' | 'trending-up' | 'award'
  | 'trophy' | 'rocket' | 'zap' | 'palette' | 'equal' | 'languages' | 'compass' | 'door-open' | 'shield' | 'life-buoy' | 'frog';

export interface Measure {
  value: number;
  target: number;
  unit: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  /** a few characters drawn inside the node on the map */
  short: string;
  icon: AchievementIconKey;
  branch: Branch;
  tier: Tier;
  /** hidden everywhere (name, description, progress) until unlocked */
  secret?: boolean;
  /** combos: the nodes they bridge on the map */
  links?: string[];
  check: (c: AchievementContext) => boolean;
  /** how close the player is, for achievements with a measurable target */
  measure?: (c: AchievementContext) => Measure;
}

// ---------------------------------------------------------------- helpers over local history
const valid = (p: Progress) => p.history.filter((t) => t.valid);
const isPerfect = (t: TestResult) => t.accuracy === 100 && t.chars.correct >= 50;

/** A real attempt, not key-mashing: 10 s or longer with 50+ correctly typed characters. Secrets that read a single test use it. */
export const isRealAttempt = (t: TestResult) => t.durationMs >= 10_000 && t.chars.correct >= 50;
/** Mirror Pond: WPM (rounded) equals accuracy (whole percent), at a speed that takes actual typing. */
export const isMirror = (t: TestResult) => isRealAttempt(t) && t.wpm >= 20 && Math.round(t.wpm) === Math.floor(t.accuracy);
/** Barely Afloat: 50% is where a test stops earning XP for accuracy; this sits just above it. */
export const isBarelyAfloat = (t: TestResult) => isRealAttempt(t) && t.accuracy >= 50 && t.accuracy < 51;
/** Tongue Twister: a real attempt typed with Frog Cursor on from the first key to the last. */
export const isFrogCursorRun = (t: TestResult) => t.frogCursor === true && isRealAttempt(t);
export const POLYGLOT_LANGUAGES = 3;
export const COMEBACK_DAYS = 30;

/**
 * Every valid test this profile has finished, kept as running totals so nothing is lost when old tests leave the
 * 1,000-test history. Signed in, the account's server totals (all devices) plus tests still waiting to upload can be
 * larger than this device's own count; the larger one wins, so nothing is counted twice.
 */
export function practiceTotals(p: Progress): { tests: number; ms: number } {
  if (!p.cloud) return p.totals;
  const pending = new Set(p.pendingSync);
  const queued = p.history.filter((t) => t.valid && pending.has(t.id));
  return {
    tests: Math.max(p.totals.tests, p.cloud.tests + queued.length),
    ms: Math.max(p.totals.ms, p.cloud.ms + queued.reduce((s, t) => s + t.durationMs, 0)),
  };
}

const testCount = (c: AchievementContext) => practiceTotals(c.progress).tests;
const bestWpm = (p: Progress) => valid(p).filter((t) => t.durationMs >= 10_000).reduce((m, t) => Math.max(m, t.wpm), 0);
const dailyDone = (p: Progress) => Object.values(p.daily).filter((d) => d.completed).length;
const lessonsPassed = (p: Progress) => lessons.filter((l) => p.lessons[l.id]?.completed).length;
const personalBests = (p: Progress) => p.xp.filter((x) => x.key.startsWith('pr:')).length;
const totalMinutes = (p: Progress) => practiceTotals(p).ms / 60_000;
const longestTestMs = (p: Progress) => valid(p).reduce((m, t) => Math.max(m, t.durationMs), 0);
const glowUp = (p: Progress) => Object.values(p.lessons).reduce((m, l) => (l.firstWpm > 0 ? Math.max(m, l.bestWpm - l.firstWpm) : m), 0);

/** Largest single jump over an earlier best in the same time/words mode. */
function biggestLeap(p: Progress): number {
  const best = new Map<string, number>();
  let leap = 0;
  for (const t of valid(p)) {
    if (t.mode !== 'time' && t.mode !== 'words') continue;
    const k = `${t.mode}:${t.mode2}`;
    const prev = best.get(k) ?? 0;
    if (prev > 0) leap = Math.max(leap, t.wpm - prev);
    best.set(k, Math.max(prev, t.wpm));
  }
  return leap;
}

function lastAccuracy(p: Progress, n: number): { count: number; avg: number } {
  const last = valid(p).slice(-n);
  return { count: last.length, avg: last.length ? last.reduce((s, t) => s + t.accuracy, 0) / last.length : 0 };
}

function longestPerfectRun(p: Progress): number {
  let run = 0;
  let best = 0;
  for (const t of valid(p)) {
    run = isPerfect(t) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Longest gap in days between two consecutive practice days (UTC calendar days of when each test was typed, as the server counts them). */
export function longestBreak(p: Progress): number {
  const days = [...new Set(valid(p).map((t) => new Date(t.createdAt).toISOString().slice(0, 10)))].sort();
  let gap = 0;
  for (let i = 1; i < days.length; i++) {
    const [a, b] = [days[i - 1]!, days[i]!];
    gap = Math.max(gap, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)); // YYYY-MM-DD parses as UTC midnight
  }
  return gap;
}

const ALL_MODES: TestResult['mode'][] = ['time', 'words', 'custom', 'zen', 'lesson', 'daily'];

/** Paths with at least one unlocked achievement (combos and secrets don't count as paths). */
export function pathsTouched(p: Progress): number {
  return BRANCHES.filter((b) => achievements.some((a) => a.branch === b.id && p.achievements[a.id])).length;
}

/** An achievement unlocked when `value` reaches `target`, with that value as its progress. */
const goal = (target: number, unit: string, value: (c: AchievementContext) => number) => ({
  check: (c: AchievementContext) => value(c) >= target,
  measure: (c: AchievementContext): Measure => ({ value: value(c), target, unit }),
});

const wpmClub = (n: number) => ({
  ...goal(n, 'wpm', (c) => bestWpm(c.progress)),
  description: `Reach ${n} WPM in a test of 10 seconds or longer.`,
  short: `${n} WPM`,
});

// Order matters: it is the order of each path on the map, from the frog outwards. Keep in sync with
// supabase/migrations/20261215000000_achievement_map.sql (ids, tiers, branches and the server's rules).
export const achievements: Achievement[] = [
  // ---------------------------------------------------------------- speed
  { id: 'wpm-30', title: 'Off the Lily Pad', icon: 'speed-30', branch: 'speed', tier: 'common', ...wpmClub(30) },
  { id: 'wpm-50', title: 'Quick Hops', icon: 'speed-50', branch: 'speed', tier: 'common', ...wpmClub(50) },
  { id: 'wpm-75', title: 'Swift Tongue', icon: 'speed-75', branch: 'speed', tier: 'rare', ...wpmClub(75) },
  { id: 'wpm-100', title: 'Triple Digits', icon: 'speed-100', branch: 'speed', tier: 'epic', ...wpmClub(100) },
  { id: 'wpm-125', title: 'Faster Than a Fly', icon: 'speed-125', branch: 'speed', tier: 'legendary', ...wpmClub(125) },

  // ---------------------------------------------------------------- precision
  {
    id: 'perfect', title: 'Spotless', short: '100%', icon: 'target-check', branch: 'precision', tier: 'common',
    description: 'Finish a test with 100% accuracy and at least 50 correct characters.',
    check: (c) => valid(c.progress).some(isPerfect),
  },
  {
    id: 'steady-80', title: 'Metronome', short: 'STEADY', icon: 'activity', branch: 'precision', tier: 'rare',
    description: 'Keep 80% consistency or better through a test of 30 seconds or longer.',
    ...goal(80, '% consistency', (c) => valid(c.progress).filter((t) => t.durationMs >= 30_000).reduce((m, t) => Math.max(m, t.consistency), 0)),
  },
  {
    id: 'sharpshooter', title: 'Sharpshooter', short: '98% AVG', icon: 'crosshair', branch: 'precision', tier: 'epic',
    description: 'Average 98% accuracy or better across your last 20 tests.',
    check: (c) => {
      const { count, avg } = lastAccuracy(c.progress, 20);
      return count >= 20 && avg >= 98;
    },
    measure: (c) => {
      const { count, avg } = lastAccuracy(c.progress, 20);
      return count < 20 ? { value: count, target: 20, unit: 'tests played' } : { value: avg, target: 98, unit: '% average' };
    },
  },

  // ---------------------------------------------------------------- milestones
  { id: 'first-test', title: 'First Hop', short: '1 TEST', icon: 'doc-check', branch: 'milestones', tier: 'common', description: 'Finish your first test.', ...goal(1, 'tests', testCount) },
  { id: 'tests-10', title: 'Finding Your Feet', short: '10', icon: 'docs-10', branch: 'milestones', tier: 'common', description: 'Finish 10 tests.', ...goal(10, 'tests', testCount) },
  { id: 'tests-100', title: 'Centurion', short: '100', icon: 'trophy-100', branch: 'milestones', tier: 'rare', description: 'Finish 100 tests.', ...goal(100, 'tests', testCount) },
  { id: 'tests-500', title: 'Pond Veteran', short: '500', icon: 'mountain', branch: 'milestones', tier: 'epic', description: 'Finish 500 tests.', ...goal(500, 'tests', testCount) },

  // ---------------------------------------------------------------- personal records
  { id: 'pb-first', title: 'New Record', short: 'PB', icon: 'award', branch: 'records', tier: 'common', description: 'Beat one of your personal bests in a timed or word-count test.', ...goal(1, 'personal bests', (c) => personalBests(c.progress)) },
  { id: 'pb-10', title: 'Record Breaker', short: '10 PB', icon: 'trophy', branch: 'records', tier: 'rare', description: 'Set 10 new personal bests.', ...goal(10, 'personal bests', (c) => personalBests(c.progress)) },
  {
    id: 'pb-leap', title: 'Leapfrog', short: '+10', icon: 'rocket', branch: 'records', tier: 'epic',
    description: 'Beat a personal best by 10 WPM or more in a single test.',
    ...goal(10, 'wpm jump', (c) => biggestLeap(c.progress)),
  },

  // ---------------------------------------------------------------- learning
  { id: 'first-lesson', title: 'Student', short: 'STUDENT', icon: 'book', branch: 'learning', tier: 'common', description: 'Pass your first lesson.', ...goal(1, 'lessons', (c) => lessonsPassed(c.progress)) },
  {
    id: 'lesson-glowup', title: 'Glow Up', short: 'GLOW UP', icon: 'trending-up', branch: 'learning', tier: 'rare',
    description: 'Improve a lesson’s best speed by 15 WPM over your first attempt at it.',
    ...goal(15, 'wpm gained', (c) => glowUp(c.progress)),
  },
  { id: 'all-lessons', title: 'Graduate', short: 'GRADUATE', icon: 'diploma', branch: 'learning', tier: 'epic', description: 'Pass every lesson.', ...goal(lessons.length, 'lessons', (c) => lessonsPassed(c.progress)) },

  // ---------------------------------------------------------------- daily challenge
  { id: 'daily-champion', title: 'Challenge Accepted', short: 'DAILY', icon: 'crown', branch: 'daily', tier: 'common', description: 'Beat a daily challenge target.', ...goal(1, 'challenges', (c) => dailyDone(c.progress)) },
  { id: 'daily-7', title: 'Daily Regular', short: '7 DAILY', icon: 'calendar-check', branch: 'daily', tier: 'rare', description: 'Beat 7 daily challenges.', ...goal(7, 'challenges', (c) => dailyDone(c.progress)) },
  { id: 'daily-30', title: 'Morning Chorus', short: '30 DAILY', icon: 'sun', branch: 'daily', tier: 'epic', description: 'Beat 30 daily challenges.', ...goal(30, 'challenges', (c) => dailyDone(c.progress)) },

  // ---------------------------------------------------------------- streaks
  { id: 'streak-3', title: 'Habit Forming', short: '3 DAYS', icon: 'sprout', branch: 'streak', tier: 'common', description: 'Practise 3 days in a row.', ...goal(3, 'days', (c) => c.longestStreak) },
  { id: 'streak-7', title: 'Week of Ribbits', short: '7 DAYS', icon: 'flame-7', branch: 'streak', tier: 'rare', description: 'Practise 7 days in a row.', ...goal(7, 'days', (c) => c.longestStreak) },
  { id: 'streak-30', title: 'Full Moon', short: '30 DAYS', icon: 'calendar-30', branch: 'streak', tier: 'legendary', description: 'Practise 30 days in a row.', ...goal(30, 'days', (c) => c.longestStreak) },

  // ---------------------------------------------------------------- endurance
  {
    id: 'marathon-120', title: 'Long Jump', short: '2 MIN', icon: 'timer', branch: 'endurance', tier: 'common',
    description: 'Finish a single test lasting two minutes or longer.',
    // 119 s: a timed test may end up to a second early (the engine's timer tolerance)
    check: (c) => longestTestMs(c.progress) >= 119_000,
    measure: (c) => {
      const ms = longestTestMs(c.progress);
      return { value: ms >= 119_000 ? 120 : Math.floor(ms / 1000), target: 120, unit: 'seconds' };
    },
  },
  { id: 'time-1h', title: 'Hour in the Pond', short: '1 HOUR', icon: 'hourglass', branch: 'endurance', tier: 'rare', description: 'Type for a total of one hour.', ...goal(60, 'minutes', (c) => totalMinutes(c.progress)) },
  { id: 'time-5h', title: 'Deep Water', short: '5 HOURS', icon: 'waves', branch: 'endurance', tier: 'epic', description: 'Type for a total of five hours.', ...goal(300, 'minutes', (c) => totalMinutes(c.progress)) },

  // ---------------------------------------------------------------- combos: bridges between two paths
  {
    id: 'combo-triple', title: 'Triple Threat', short: 'TRIPLE', icon: 'zap', branch: 'combo', tier: 'epic', links: ['wpm-50', 'steady-80'],
    description: 'In one test of 30 seconds or longer: 60+ WPM, 98%+ accuracy and 80%+ consistency.',
    check: (c) => valid(c.progress).some((t) => t.durationMs >= 30_000 && t.wpm >= 60 && t.accuracy >= 98 && t.consistency >= 80),
  },
  {
    id: 'combo-renaissance', title: 'Renaissance Frog', short: 'ALL 8', icon: 'palette', branch: 'combo', tier: 'epic', links: ['tests-10', 'pb-first'],
    description: 'Unlock at least one achievement on every one of the eight paths.',
    ...goal(BRANCHES.length, 'paths', (c) => pathsTouched(c.progress)),
  },

  // ---------------------------------------------------------------- secrets
  {
    id: 'secret-mirror', title: 'Mirror Pond', short: 'MIRROR', icon: 'equal', branch: 'secret', tier: 'rare', secret: true,
    description: 'Finish a test where your WPM and your accuracy show the same number (20+ WPM, 10+ seconds, 50+ correct characters).',
    check: (c) => valid(c.progress).some(isMirror),
  },
  {
    id: 'secret-barely', title: 'Barely Afloat', short: 'AFLOAT', icon: 'life-buoy', branch: 'secret', tier: 'common', secret: true,
    description: 'Finish a test at 50–51% accuracy, a whisker above the point where accuracy stops earning XP (10+ seconds, 50+ correct characters).',
    check: (c) => valid(c.progress).some(isBarelyAfloat),
  },
  {
    id: 'secret-polyglot', title: 'Polyglot Frog', short: 'POLYGLOT', icon: 'languages', branch: 'secret', tier: 'rare', secret: true,
    description: `Finish tests in ${POLYGLOT_LANGUAGES} different languages.`,
    check: (c) => new Set(valid(c.progress).map((t) => t.language)).size >= POLYGLOT_LANGUAGES,
  },
  {
    id: 'secret-explorer', title: 'Pond Hopper', short: 'HOPPER', icon: 'compass', branch: 'secret', tier: 'rare', secret: true,
    description: 'Finish a timed, word-count, zen, custom, lesson and daily challenge test.',
    check: (c) => {
      const modes = new Set(valid(c.progress).map((t) => t.mode));
      return ALL_MODES.every((m) => modes.has(m));
    },
  },
  {
    id: 'secret-comeback', title: 'Back to the Pond', short: 'RETURN', icon: 'door-open', branch: 'secret', tier: 'rare', secret: true,
    description: `Come back and practise after ${COMEBACK_DAYS} days or more away.`,
    check: (c) => longestBreak(c.progress) >= COMEBACK_DAYS,
  },
  {
    id: 'secret-untouchable', title: 'Untouchable', short: '5×100%', icon: 'shield', branch: 'secret', tier: 'legendary', secret: true,
    description: 'Finish five tests in a row with 100% accuracy (50+ correct characters each).',
    check: (c) => longestPerfectRun(c.progress) >= 5,
  },
  {
    id: 'secret-frog-cursor', title: 'Tongue Twister', short: 'TONGUE', icon: 'frog', branch: 'secret', tier: 'common', secret: true,
    description: 'Finish a test with Frog Cursor on from the first key to the last (10+ seconds, 50+ correct characters).',
    check: (c) => valid(c.progress).some(isFrogCursorRun),
  },
];

export const achievementById = (id: string) => achievements.find((a) => a.id === id);
export const xpFor = (a: Achievement) => TIER_XP[a.tier];
export const achievementXpKey = (id: string) => `achievement:${id}`;

/** Achievements not yet in progress.achievements whose conditions now hold, including combos those unlocks complete. */
export function newlyUnlocked(c: AchievementContext): Achievement[] {
  const found: Achievement[] = [];
  let progress = c.progress;
  for (;;) {
    const more = achievements.filter((a) => !progress.achievements[a.id] && !found.includes(a) && a.check({ ...c, progress }));
    if (!more.length) return found;
    found.push(...more);
    progress = { ...progress, achievements: { ...progress.achievements, ...Object.fromEntries(more.map((a) => [a.id, 'pending'])) } };
  }
}
