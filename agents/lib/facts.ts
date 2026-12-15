/**
 * Every product fact the gateway states that the code can give us, read from FrogType's own modules at build time.
 * Nothing here is copied: change a lesson, achievement, XP value or leaderboard board in ../src or ../api and the next
 * build of this site (pages, llms-full.txt, lessons.json) says the new thing.
 */
import { categories, lessons, type Lesson } from '@frogtype/domain/lessons';
import { achievements as allAchievements, TIER_XP, xpFor } from '@frogtype/domain/achievements';
import { aboutIntro, aboutSections } from '@frogtype/domain/about';
import { XP, xpForLevel } from '@frogtype/domain/progression';
import { dailyChallenge } from '@frogtype/domain/daily';
import { MIN_CHARS_FOR_ANALYSIS, MIN_TESTS_FOR_ANALYSIS } from '@frogtype/domain/analysis';
import { FINGERS, ROWS, type Finger } from '@frogtype/domain/keyboard';
import { languages } from '@frogtype/data/wordlists';
import { BOARDS } from '../../api/leaderboards';
import { product } from './site';

/** Secret achievements stay secret here too: only their number is published. */
const achievements = allAchievements.filter((a) => !a.secret);
export const secretAchievements = allAchievements.length - achievements.length;

export { aboutIntro, aboutSections, achievements, categories, lessons, XP, TIER_XP, xpFor, MIN_CHARS_FOR_ANALYSIS, MIN_TESTS_FOR_ANALYSIS };

export const languageNames = languages.map((l) => l.label);

export const lessonUrl = (id: string) => product(`lessons/${id}`);
export const categoryTitle = (id: string) => categories.find((c) => c.id === id)?.title ?? id;

/** The keys each lesson adds to the course: characters in its `keys` that no earlier lesson listed. */
export interface CurriculumLesson extends Lesson {
  number: number;
  newKeys: string[];
  url: string;
}

export const curriculum: CurriculumLesson[] = (() => {
  const seen = new Set<string>();
  return lessons.map((l, i) => {
    const newKeys = [...new Set(l.keys)].filter((k) => !seen.has(k));
    newKeys.forEach((k) => seen.add(k));
    return { ...l, number: i + 1, newKeys, url: lessonUrl(l.id) };
  });
})();

export const curriculumByCategory = categories.map((c) => ({ ...c, lessons: curriculum.filter((l) => l.category === c.id) }));

export const levels = (['Beginner', 'Intermediate', 'Advanced'] as const).map((level) => {
  const cats = curriculumByCategory.filter((c) => c.level === level);
  return { level, categories: cats, lessonCount: cats.reduce((n, c) => n + c.lessons.length, 0) };
});

const targets = (pick: (l: Lesson) => number) => {
  const v = lessons.map(pick);
  return { min: Math.min(...v), max: Math.max(...v) };
};
export const lessonWpmRange = targets((l) => l.targetWpm);
export const lessonAccuracyRange = targets((l) => l.targetAccuracy);

/** Which finger types which key on the lesson keyboard (US QWERTY), from the same table the on-screen keyboard uses. */
export const fingerMap: { finger: string; keys: string[] }[] = (() => {
  const by = new Map<Finger, string[]>();
  for (const key of ROWS.flat()) {
    const list = by.get(key.finger) ?? [];
    list.push(key.base === ' ' ? 'Space' : key.base || key.label!);
    by.set(key.finger, list);
  }
  return FINGERS.map((f) => ({ finger: f.name, keys: by.get(f.id) ?? [] }));
})();

export const leaderboardBoards = BOARDS.map(([mode, n]) => (mode === 'time' ? `${n} seconds` : `${n} words`));
export const timePresets = BOARDS.filter(([m]) => m === 'time').map(([, n]) => n);
export const wordPresets = BOARDS.filter(([m]) => m === 'words').map(([, n]) => n);

/** The daily challenge's ranges, measured from the real generator over two years of dates rather than restated. */
export const daily = (() => {
  const start = Date.UTC(2026, 0, 1);
  const days = Array.from({ length: 730 }, (_, i) => dailyChallenge(new Date(start + i * 86_400_000).toISOString().slice(0, 10)));
  const range = (v: number[]) => ({ min: Math.min(...v), max: Math.max(...v) });
  return {
    words: range(days.map((d) => d.words.length)),
    wpm: range(days.map((d) => d.targetWpm)),
    accuracy: range(days.map((d) => d.targetAccuracy)),
  };
})();

/** Cumulative XP for the first few levels, from the real formula. */
export const levelTable = [2, 3, 4, 5, 10, 20].map((level) => ({ level, xp: xpForLevel(level) }));

export const counts = {
  lessons: lessons.length,
  categories: categories.length,
  achievements: achievements.length,
  boards: BOARDS.length,
  languages: languages.length,
};
