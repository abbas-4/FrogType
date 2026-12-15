import { BRANCHES, achievementById, type Achievement, type Branch } from '../domain/achievements';

/** One hue per path; learning is the brand green. Secrets glow moon-white once found. */
export const BRANCH_COLOR: Record<Branch, string> = {
  speed: '#f59e4a',
  precision: '#ec6fb0',
  milestones: '#5b9cf5',
  records: '#a78bfa',
  learning: 'var(--ft-brand)',
  daily: '#e8c547',
  streak: '#ef6461',
  endurance: '#2fc6b5',
  combo: '#c9d0d8',
  secret: '#e4ebf3',
};

export const branchTitle = (b: Branch) => (b === 'combo' ? 'Combo' : b === 'secret' ? 'Secret' : BRANCHES.find((x) => x.id === b)!.title);

/** Colours a pad is painted in: combos are split between the paths they bridge, Renaissance shows all eight. */
export function padColors(a: Achievement): string[] {
  if (a.id === 'combo-renaissance') return BRANCHES.map((b) => BRANCH_COLOR[b.id]);
  if (a.links) return a.links.map((id) => BRANCH_COLOR[achievementById(id)!.branch]);
  return [BRANCH_COLOR[a.branch]];
}

const pt = (cx: number, cy: number, r: number, deg: number) => `${(cx + r * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(cy + r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;

/** A lily pad: a disc with a wedge cut out near the top. */
export function padPath(cx: number, cy: number, r: number): string {
  return `M${cx} ${cy}L${pt(cx, cy, r, -58)}A${r} ${r} 0 1 1 ${pt(cx, cy, r, -92)}Z`;
}

/** Equal pie slices, for painting a pad in several colours. */
export function slices(cx: number, cy: number, r: number, n: number): string[] {
  const step = 360 / n;
  return Array.from({ length: n }, (_, i) => `M${cx} ${cy}L${pt(cx, cy, r, -90 + i * step)}A${r} ${r} 0 0 1 ${pt(cx, cy, r, -90 + (i + 1) * step)}Z`);
}

export type PadState = 'unlocked' | 'locked' | 'hidden';
