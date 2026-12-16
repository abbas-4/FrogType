import { describe, expect, it } from 'vitest';
import { CENTER_EXTENT, MAP_BOUNDS, MAP_LINKS, MAP_POS, NODE_EXTENT, NODE_R, pathStart, type Point } from '../src/domain/achievementMap';
import { achievements } from '../src/domain/achievements';

/** breathing room between the outer rings of two neighbours, in px at 100% zoom */
const GAP = 16;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** shortest distance from p to the segment a-b */
function toSegment(p: Point, a: Point, b: Point) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}
const nodes = achievements.map((a) => ({ id: a.id, short: a.short, p: MAP_POS.get(a.id)! }));

describe('achievement map layout', () => {
  it('places every achievement exactly once', () => {
    expect(nodes.every((n) => n.p)).toBe(true);
    expect(MAP_POS.size).toBe(achievements.length);
  });

  it('leaves room around every node: no two overlap, and none touches the frog or its level pill', () => {
    for (const [i, a] of nodes.entries()) {
      expect(dist(a.p, { x: 0, y: 0 }), a.id).toBeGreaterThanOrEqual(CENTER_EXTENT + NODE_EXTENT + GAP);
      for (const b of nodes.slice(i + 1)) expect(dist(a.p, b.p), `${a.id} / ${b.id}`).toBeGreaterThanOrEqual(2 * NODE_EXTENT + GAP);
    }
  });

  it('draws no line through a node it does not connect', () => {
    for (const l of MAP_LINKS) {
      const from = l.from ? MAP_POS.get(l.from)! : pathStart(l.to);
      const to = MAP_POS.get(l.to)!;
      for (const n of nodes) {
        if (n.id === l.from || n.id === l.to) continue;
        expect(toSegment(n.p, from, to), `${l.from ?? 'frog'} → ${l.to} passes ${n.id}`).toBeGreaterThan(NODE_EXTENT + 4);
      }
    }
  });

  it('fits every label inside its lily pad (Roboto Mono: 0.6 em per character at 10.5 px)', () => {
    for (const n of nodes) expect(n.short.length * 10.5 * 0.6, n.id).toBeLessThanOrEqual(2 * NODE_R - 10);
  });

  it('keeps each path on its own spoke, ordered outward from the frog', () => {
    for (const branch of new Set(achievements.map((a) => a.branch))) {
      if (branch === 'combo' || branch === 'secret') continue;
      const path = achievements.filter((a) => a.branch === branch).map((a) => MAP_POS.get(a.id)!);
      const r = path.map((p) => Math.hypot(p.x, p.y));
      expect(r).toEqual([...r].sort((x, y) => x - y));
      const angles = new Set(path.map((p) => Math.round((Math.atan2(p.y, p.x) * 180) / Math.PI)));
      expect(angles.size, branch).toBe(1);
    }
  });

  it('bounds contain every node with its rings', () => {
    for (const n of nodes) {
      expect(n.p.x - NODE_EXTENT).toBeGreaterThan(MAP_BOUNDS.minX);
      expect(n.p.x + NODE_EXTENT).toBeLessThan(MAP_BOUNDS.maxX);
      expect(n.p.y - NODE_EXTENT).toBeGreaterThan(MAP_BOUNDS.minY);
      expect(n.p.y + NODE_EXTENT).toBeLessThan(MAP_BOUNDS.maxY);
    }
  });
});
