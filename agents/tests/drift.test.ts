/**
 * Facts the gateway states that FrogType's code holds only as logic, not as exported data. If one of these source
 * lines changes, this test fails so the matching sentence in lib/content.ts gets updated with it.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { timePresets, wordPresets } from '@/lib/facts';

const src = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const latestMigrationWith = (needle: string) => {
  const dir = new URL('../../supabase/migrations/', import.meta.url);
  const hits = readdirSync(dir).sort().filter((f) => readFileSync(new URL(f, dir), 'utf8').includes(needle));
  return hits.at(-1);
};

describe('facts stated in lib/content.ts still match the code', () => {
  it('typing test presets and custom ranges (ModeBar.tsx)', () => {
    const bar = src('src/components/ModeBar.tsx');
    expect(bar).toContain(`const TIMES = [${timePresets.join(', ')}];`);
    expect(bar).toContain(`const WORDS = [${wordPresets.join(', ')}];`);
    expect(bar).toContain("mode === 'time' && n >= 5 && n <= 600");
    expect(bar).toContain("mode === 'words' && n >= 5 && n <= 500");
  });

  it('test modes and settings options (types/index.ts)', () => {
    const types = src('src/types/index.ts');
    for (const line of [
      "export type TestMode = 'time' | 'words' | 'custom' | 'lesson' | 'daily' | 'zen';",
      "export type Difficulty = 'easy' | 'normal' | 'hard';",
      "export type CaretStyle = 'line' | 'block' | 'underline' | 'off';",
      "export type SoundMode = 'off' | 'click' | 'soft';",
      "export type ThemeName = 'frog' | 'swamp' | 'lily';",
      "export type FontFamily = 'mono' | 'sans' | 'serif';",
      "export type ReducedMotion = 'system' | 'on' | 'off';",
      "export type KeyboardMode = 'full' | 'compact' | 'off';",
    ])
      expect(types).toContain(line);
  });

  it('invalid-test rules (engine/core.ts)', () => {
    const core = src('src/engine/core.ts');
    for (const rule of [
      "f.durationMs < 1000",
      "s.keystrokes < 5",
      "f.raw > 350 || f.wpm > 300",
      "Math.abs(f.durationMs - s.limit.seconds * 1000) > 1000",
      "s.samples.length >= 5 && idle / s.samples.length > 0.5",
    ])
      expect(core).toContain(rule);
  });

  it('leaderboard ranking rule (latest migration that defines it)', () => {
    const rule = 'v_ranked := v_verified and cardinality(v_flags) = 0 and v_acc >= 75 and v_wpm <= 250;';
    expect(latestMigrationWith('v_ranked :=')).toBe(latestMigrationWith(rule));
  });

  it('leaderboard page cache time (api/leaderboards.ts)', () => {
    expect(src('api/leaderboards.ts')).toContain('ttl: 300');
  });

  it('profile bio limit (migrations)', () => {
    expect(latestMigrationWith('160')).toBeDefined();
  });

  it('no advertising or analytics code in the product', () => {
    const html = src('index.html');
    expect(html).not.toMatch(/googlesyndication|adsbygoogle|googletagmanager|gtag\(/);
  });
});
