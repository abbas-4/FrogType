// Geometry of the achievement map, in world units (1 unit = 1 CSS px at 100% zoom), with your frog at (0, 0).
// Positions depend only on the catalogue, never on progress, so the map never shifts as achievements unlock.
import { BRANCHES, achievements, type Achievement } from './achievements';

export const NODE_R = 32;
/** a node's full footprint: progress ring at NODE_R + 5, focus ring at NODE_R + 9 */
export const NODE_EXTENT = NODE_R + 9;
export const CENTER_R = 58;
/** the frog's level ring and the LV pill under it */
export const CENTER_EXTENT = CENTER_R + 20;
/** distance from the frog to each path's first step, and between steps */
const FIRST = 170;
const STEP = 110;

type PathId = (typeof BRANCHES)[number]['id'];
/** eight paths, evenly 45° apart (0° points right, angles grow clockwise as on screen) */
const ANGLE: Record<PathId, number> = { speed: 0, endurance: 45, streak: 90, daily: 135, learning: 180, records: -135, milestones: -90, precision: -45 };
/** combos sit between the two paths they bridge; secrets float, unconnected, in the remaining gaps */
const FLOATING: Record<string, [deg: number, r: number]> = {
  'combo-triple': [-22.5, 330],
  'combo-renaissance': [-112.5, 330],
  'secret-mirror': [-67.5, 440],
  'secret-barely': [22.5, 440],
  'secret-polyglot': [67.5, 440],
  'secret-explorer': [112.5, 440],
  'secret-comeback': [157.5, 440],
  'secret-untouchable': [-157.5, 440],
  'secret-frog-cursor': [-22.5, 440],
};

export interface Point {
  x: number;
  y: number;
}
const polar = (deg: number, r: number): Point => ({ x: Math.round(Math.cos((deg * Math.PI) / 180) * r * 10) / 10, y: Math.round(Math.sin((deg * Math.PI) / 180) * r * 10) / 10 });

export interface MapLink {
  /** null: the path starts at the frog */
  from: string | null;
  to: string;
  /** the path whose colour the line takes */
  colorOf: Achievement['branch'];
}

function build() {
  const pos = new Map<string, Point>();
  const links: MapLink[] = [];
  for (const b of BRANCHES) {
    const path = achievements.filter((a) => a.branch === b.id);
    path.forEach((a, i) => {
      pos.set(a.id, polar(ANGLE[b.id], FIRST + STEP * i));
      links.push({ from: path[i - 1]?.id ?? null, to: a.id, colorOf: b.id });
    });
  }
  for (const a of achievements) {
    const f = FLOATING[a.id];
    if (f) pos.set(a.id, polar(...f));
    for (const l of a.links ?? []) links.push({ from: l, to: a.id, colorOf: achievements.find((x) => x.id === l)!.branch });
  }
  return { pos, links };
}

export const { pos: MAP_POS, links: MAP_LINKS } = build();

/** where a path's line leaves the frog: just outside its level ring */
export const pathStart = (to: string): Point => {
  const p = MAP_POS.get(to)!;
  const d = Math.hypot(p.x, p.y);
  return { x: (p.x / d) * (CENTER_R + 10), y: (p.y / d) * (CENTER_R + 10) };
};

/** everything drawn, with a margin: what "see the whole map" has to fit */
export const MAP_BOUNDS = (() => {
  const xs = [...MAP_POS.values()].map((p) => p.x);
  const ys = [...MAP_POS.values()].map((p) => p.y);
  const m = NODE_EXTENT + 24;
  return { minX: Math.min(...xs) - m, maxX: Math.max(...xs) + m, minY: Math.min(...ys) - m, maxY: Math.max(...ys) + m };
})();
