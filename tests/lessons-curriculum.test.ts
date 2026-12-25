// The curriculum is data: these checks keep it teachable (no key used before it is taught) and playable.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { engineReducer, finalStats, initEngine, invalidReason, type EngineAction } from '../src/engine/core';
import { categories, keyFingers, lessons } from '../src/domain/lessons';
import { lessonIds } from '../src/domain/lessonIds';
import { keyForChar } from '../src/domain/keyboard';
import { lessonGuidance } from '../src/domain/lessonGuidance';

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);

describe('lesson curriculum', () => {
  it('lessonIds lists exactly the lessons, in order', () => {
    expect(lessonIds).toEqual(lessons.map((l) => l.id));
  });

  it('has unique ids and every lesson in a known category', () => {
    expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
    for (const l of lessons) expect(categories.map((c) => c.id), l.id).toContain(l.category);
    for (const c of categories) expect(lessons.some((l) => l.category === c.id), c.id).toBe(true);
  });

  it('lists lessons in category order, so Next walks the lessons page top to bottom', () => {
    const order = lessons.map((l) => categories.findIndex((c) => c.id === l.category));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('keeps levels in Beginner, Intermediate, Advanced order', () => {
    const rank = { Beginner: 0, Intermediate: 1, Advanced: 2 };
    const levels = categories.map((c) => rank[c.level]);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
  });

  it('never uses a key before a lesson has taught it', () => {
    const taught = new Set<string>([' ']);
    let capitals = false;
    for (const l of lessons) {
      for (const k of l.keys) taught.add(k.toLowerCase()).add(k);
      if (l.category === 'caps') capitals = true;
      for (const ch of new Set(l.text)) {
        const known = /[A-Z]/.test(ch) ? capitals && taught.has(ch.toLowerCase()) : taught.has(ch);
        expect(known, `${l.id} uses "${ch}" before it is taught`).toBe(true);
      }
    }
  });

  it('teaches only keys on the layout, so each lesson page can name their fingers', () => {
    for (const l of lessons) for (const k of l.keys) expect(keyForChar(k), `${l.id}: ${k}`).toBeDefined();
    expect(keyFingers(lessons.find((l) => l.id === 'home-2')!)).toEqual([
      'J: right index finger', 'K: right middle finger', 'L: right ring finger', ';: right pinky',
    ]);
  });

  it('gives every lesson its own practice guidance, with no sentence shared between lessons', () => {
    expect(Object.keys(lessonGuidance).sort()).toEqual(lessons.map((l) => l.id).sort());
    const seen = new Map<string, string>();
    for (const l of lessons) {
      const text = lessonGuidance[l.id]!;
      const words = text.split(/\s+/).length;
      // specific advice, not padding: a short paragraph, never a stub or an essay
      expect(words, l.id).toBeGreaterThanOrEqual(40);
      expect(words, l.id).toBeLessThanOrEqual(110);
      for (const sentence of text.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
        const key = sentence.toLowerCase();
        expect(seen.get(key) ?? l.id, `"${sentence}" is in ${seen.get(key)} and ${l.id}`).toBe(l.id);
        seen.set(key, l.id);
      }
    }
  });

  it('has text that renders and types cleanly', () => {
    for (const l of lessons) {
      expect(l.text, l.id).toMatch(/^[\x21-\x7e]+( [\x21-\x7e]+)*$/); // printable ASCII, single spaces, no padding
      for (const w of l.text.split(' ')) expect(w.length, `${l.id}: ${w}`).toBeLessThanOrEqual(24); // words never wrap; keep them phone-width
      expect(l.title && l.description, l.id).toBeTruthy();
      expect(l.targetWpm, l.id).toBeGreaterThanOrEqual(10);
      expect(l.targetWpm, l.id).toBeLessThanOrEqual(60);
      expect(l.targetAccuracy, l.id).toBeGreaterThanOrEqual(90);
      expect(l.targetAccuracy, l.id).toBeLessThanOrEqual(98);
    }
  });

  it.each(lessons.map((l) => [l.id, l] as const))('%s is playable to the end and passable at its targets', (_id, l) => {
    const step = 60_000 / (l.targetWpm * 1.1 * 5); // ms per character, 10% faster than the target
    // the player ticks the engine between keys, which is what samples each second
    const actions: EngineAction[] = [...l.text].flatMap((c, i): EngineAction[] => [{ type: 'tick', now: i * step }, c === ' ' ? { type: 'space', now: i * step } : { type: 'char', char: c, now: i * step }]);
    const end = actions.reduce(engineReducer, initEngine(l.text.split(' '), { kind: 'words', editable: true }));
    expect(end.finishedAt).not.toBeNull();
    const stats = finalStats(end);
    expect(stats.accuracy).toBe(100);
    expect(stats.wpm).toBeGreaterThanOrEqual(l.targetWpm);
    expect(invalidReason(stats, end)).toBeUndefined();
  });

  it('keeps the database lesson catalogue in step: the server checks ids and pass targets', () => {
    const sql = readdirSync('supabase/migrations')
      .map((f) => readFileSync(`supabase/migrations/${f}`, 'utf8'))
      .join('\n');
    const rows = [...sql.matchAll(/^\s*\('([a-z0-9-]+)', '([a-z]+)', '((?:[^']|'')+)', (\d+), (\d+)\)[,;]/gm)].map((m) => ({
      id: m[1]!,
      category: m[2]!,
      title: m[3]!.replaceAll("''", "'"),
      targetWpm: Number(m[4]),
      targetAccuracy: Number(m[5]),
    }));
    const expected = lessons.map(({ id, category, title, targetWpm, targetAccuracy }) => ({ id, category, title, targetWpm, targetAccuracy }));
    expect(rows.sort(byId)).toEqual(expected.sort(byId));
  });
});
