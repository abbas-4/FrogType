import { generateSeededWords } from '../engine/words';
import { hashString } from '../engine/random';
import { XP } from './progression';

export interface DailyChallenge {
  date: string; // UTC YYYY-MM-DD
  words: string[];
  targetWpm: number;
  targetAccuracy: number;
}

/**
 * Deterministic: every client computes the same challenge for a UTC date.
 * Bump CHALLENGE_VERSION if the word list or generator changes, so dates never silently change content mid-day.
 */
export const CHALLENGE_VERSION = 1;

export function dailyChallenge(date: string): DailyChallenge {
  const seed = hashString(`frogtype-daily-v${CHALLENGE_VERSION}-${date}`);
  const words = generateSeededWords(30, { language: 'english', difficulty: 'normal', punctuation: true, numbers: false }, seed);
  return {
    date,
    words,
    targetWpm: 35 + (seed % 6) * 5, // 35..60
    targetAccuracy: 92 + ((seed >>> 8) % 5), // 92..96
  };
}

/**
 * How the challenge works, under the test on /lessons/daily. vite.config.ts prerenders the same text for crawlers:
 * the words change every day, so this is the page's only lasting content. Keep it in step with dailyChallenge.
 */
export const dailyGuidance = [
  'Everyone gets the same 30 words each day: English words with punctuation, chosen from the date. A new challenge starts at 00:00 UTC.',
  `Each day sets its own target, from 35 to 60 WPM at 92% to 96% accuracy. Reach both in one test to complete the challenge and earn ${XP.daily} XP. Retry as often as you like: your best speed and accuracy for the day are kept.`,
  'Complete the challenge on consecutive days to build a daily streak, shown on the Lessons page.',
];

export function meetsTarget(c: DailyChallenge, wpm: number, accuracy: number): boolean {
  return wpm >= c.targetWpm && accuracy >= c.targetAccuracy;
}
