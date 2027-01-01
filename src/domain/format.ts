import type { TestResult } from '../types';

export function modeLabel(r: Pick<TestResult, 'mode' | 'mode2' | 'lessonId' | 'dailyDate'>): string {
  switch (r.mode) {
    case 'time':
      return `time ${r.mode2}s`;
    case 'words':
      return `words ${r.mode2}`;
    case 'custom':
      return `custom ${r.mode2} words`;
    case 'lesson':
      return `lesson ${r.lessonId ?? ''}`;
    case 'zen':
      return 'zen';
    case 'daily':
      return `daily ${r.dailyDate ?? ''}`;
  }
}

export const formatDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
export const titleCase = (s: string) => s[0]!.toUpperCase() + s.slice(1);
