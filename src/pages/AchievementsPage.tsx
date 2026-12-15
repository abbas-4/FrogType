import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { Card, PageTitle } from '../components/ui';
import { Pad, PadBadge } from '../components/LilyPad';
import { BRANCH_COLOR, branchTitle, type PadState } from '../components/achievementStyle';
import { BRANCHES, achievements, xpFor, type Achievement, type Measure, type Tier } from '../domain/achievements';
import { localDay } from '../domain/dates';
import { levelFromXp, totalXp } from '../domain/progression';
import { activityDays } from '../domain/recordResult';
import { calcStreaks } from '../domain/streaks';
import { progressOwner, useProgress } from '../state/store';
import type { Progress } from '../types';

/** Signed in: where an unlocked achievement stands with the server. Guests have no account to verify against. */
type Standing = 'verified' | 'account' | 'device';

interface NodeView {
  a: Achievement;
  /** what the DOM calls this node: an undiscovered secret gets a neutral name (secret-1…) instead of its id */
  key: string;
  at?: string;
  state: PadState;
  standing?: Standing;
  m?: Measure;
  /** 0..1 towards the target (1 once unlocked) */
  ratio: number;
  /** unlocked since the player last opened this page */
  fresh: boolean;
}

const TIER_LABEL: Record<Tier, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
const TIER_RANK: Record<Tier, number> = { common: 0, rare: 1, epic: 2, legendary: 3 };
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

// ---------------------------------------------------------------- "new since last visit", per account on this device
const seenKey = () => `frogtype:achievements-seen:${progressOwner() ?? 'guest'}`;
function readSeen(): string | null {
  try {
    return localStorage.getItem(seenKey());
  } catch {
    return null;
  }
}

function useNodes(progress: Progress): NodeView[] {
  const [seen] = useState(readSeen);
  useEffect(() => {
    try {
      localStorage.setItem(seenKey(), new Date().toISOString());
    } catch {
      /* private mode: no ripples next time, nothing else changes */
    }
  }, []);
  return useMemo(() => {
    const streaks = calcStreaks(activityDays(progress.history), localDay(new Date()));
    const ctx = { progress, currentStreak: streaks.current, longestStreak: streaks.longest };
    const signedIn = progressOwner() !== null;
    const secretIds = achievements.filter((a) => a.secret).map((a) => a.id);
    return achievements.map((a) => {
      const at = progress.achievements[a.id];
      const state: PadState = at ? 'unlocked' : a.secret ? 'hidden' : 'locked';
      // a secret's progress would give it away
      const m = state === 'locked' ? a.measure?.(ctx) : undefined;
      const ratio = at ? 1 : m ? Math.max(0, Math.min(1, m.value / m.target)) : 0;
      const key = state === 'hidden' ? `secret-${secretIds.indexOf(a.id) + 1}` : a.id;
      const onServer = progress.cloud?.achievements[a.id];
      const standing: Standing | undefined = !at || !signedIn ? undefined : onServer === true ? 'verified' : onServer === false ? 'account' : 'device';
      return { a, key, at, state, standing, m, ratio, fresh: !!at && seen !== null && at > seen };
    });
  }, [progress, seen]);
}

export default function AchievementsPage() {
  const progress = useProgress();
  const nodes = useNodes(progress);
  const [selected, setSelected] = useState<string | null>(null);
  const xp = totalXp(progress.xp);
  const lvl = levelFromXp(xp);

  const unlocked = nodes.filter((n) => n.at);
  const secrets = nodes.filter((n) => n.a.secret);
  const secretsFound = secrets.filter((n) => n.at).length;
  const earnedXp = unlocked.reduce((s, n) => s + xpFor(n.a), 0);
  const possibleXp = nodes.reduce((s, n) => s + xpFor(n.a), 0);
  const rarest = [...unlocked].sort((x, y) => TIER_RANK[y.a.tier] - TIER_RANK[x.a.tier] || y.at!.localeCompare(x.at!))[0];
  const nextUp = nodes.filter((n) => n.state === 'locked' && n.m && n.ratio < 1).sort((x, y) => y.ratio - x.ratio).slice(0, 3);
  const recentXp = [...progress.xp].reverse().slice(0, 12);

  // "next up" never lists secrets, so these ids are never neutral keys
  const focusNode = (id: string) => {
    setSelected(id);
    const wide = typeof window.matchMedia === 'function' && window.matchMedia(MAP_MEDIA).matches;
    document.getElementById(wide ? `node-${id}` : `row-${id}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };

  return (
    <div>
      <PageTitle
        sub={
          <>
            {unlocked.length} of {achievements.length} unlocked
            <span className="mx-2 text-surface-2">·</span>
            <span title="Secret achievements stay hidden until you find them">
              {secretsFound} of {secrets.length} secrets found
            </span>
          </>
        }
      >
        Achievements
      </PageTitle>

      <Card className="mb-6">
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <div className="text-xs uppercase tracking-wider text-sub">level</div>
              <div className="text-right text-sm text-sub tabular-nums">
                {lvl.into} / {lvl.needed} XP to level {lvl.level + 1} · {xp} XP total
              </div>
            </div>
            <div className="mt-1 flex items-center gap-4">
              <div className="text-4xl font-semibold text-brand tabular-nums">{lvl.level}</div>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="XP to next level" aria-valuenow={lvl.into} aria-valuemin={0} aria-valuemax={lvl.needed}>
                <div className="h-full bg-brand" style={{ width: `${lvl.progress * 100}%` }} />
              </div>
            </div>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-sub">achievement xp</dt>
              <dd className="text-text tabular-nums">
                {earnedXp} <span className="text-sub">/ {possibleXp}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-sub">rarest find</dt>
              <dd className="flex items-center gap-2 text-text">
                {rarest ? (
                  <>
                    <PadBadge a={rarest.a} state="unlocked" size={20} />
                    {rarest.a.title}
                  </>
                ) : (
                  <span className="text-sub">—</span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {nextUp.length > 0 && (
          <div className="mt-5 border-t border-surface-2 pt-4">
            <h2 className="mb-2 text-xs uppercase tracking-wider text-sub">next up</h2>
            <ul className="grid gap-2 sm:grid-cols-3" aria-label="Closest achievements">
              {nextUp.map((n) => (
                <li key={n.a.id}>
                  <button type="button" onClick={() => focusNode(n.a.id)} className="flex w-full items-center gap-3 rounded-lg bg-surface-2/40 px-3 py-2 text-left transition-colors hover:bg-surface-2/80 focus-visible:outline-2 focus-visible:outline-brand">
                    <PadBadge a={n.a} state="locked" size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-text">{n.a.title}</span>
                      <span className="mt-1 block h-1 overflow-hidden rounded-full bg-surface-2">
                        <span className="block h-full" style={{ width: `${n.ratio * 100}%`, background: BRANCH_COLOR[n.a.branch] }} />
                      </span>
                    </span>
                    <span className="text-xs text-sub tabular-nums">{Math.floor(n.ratio * 100)}%</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <ProgressMap nodes={nodes} level={lvl.level} levelProgress={lvl.progress} selected={selected} onSelect={setSelected} />
      <Trails nodes={nodes} selected={selected} />

      <Card className="mt-6">
        <h2 className="mb-3 text-sm font-medium text-sub">Recent XP</h2>
        {recentXp.length === 0 ? (
          <p className="text-sm text-sub">Complete tests, lessons and daily challenges to earn XP.</p>
        ) : (
          <ul className="divide-y divide-surface-2 text-sm">
            {recentXp.map((t) => (
              <li key={t.key} className="flex justify-between py-2">
                <span className="text-text">{t.reason}</span>
                <span className="text-brand tabular-nums">+{t.amount}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- details (map popover and phone rows)
function Detail({ n, headingId }: { n: NodeView; headingId?: string }) {
  const { a } = n;
  const color = BRANCH_COLOR[a.branch];
  if (n.state === 'hidden') {
    return (
      <>
        <div className="text-xs font-medium uppercase tracking-wider text-sub">Secret</div>
        <h3 id={headingId} className="mt-1 font-semibold text-text">Undiscovered</h3>
        <p className="mt-1 text-sm text-sub">Something unusual reveals this one. Keep exploring FrogType.</p>
        <p className="mt-3 text-xs text-sub">Reward: ???</p>
      </>
    );
  }
  return (
    <>
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider">
        <span style={{ color }}>{branchTitle(a.branch)}</span>
        <span className="text-sub">· {TIER_LABEL[a.tier]}</span>
        {n.fresh && <span className="rounded bg-brand/15 px-1.5 text-[10px] text-brand">new</span>}
      </div>
      <h3 id={headingId} className="mt-1 font-semibold text-text">
        {a.title}
      </h3>
      <p className="mt-1 text-sm text-sub">{a.description}</p>
      {n.at ? (
        <>
          <p className="mt-3 flex flex-wrap justify-between gap-x-4 text-sm">
            <span className="text-text">Unlocked {day(n.at)}</span>
            <span className="text-brand tabular-nums">+{xpFor(a)} XP</span>
          </p>
          {n.standing && <p className="mt-2 text-xs text-sub" data-standing={n.standing}>{STANDING[n.standing]}</p>}
        </>
      ) : (
        <>
          {n.m && (
            <>
              <p className="mt-3 text-sm text-text tabular-nums">
                {fmt(Math.min(n.m.value, n.m.target))} / {fmt(n.m.target)} {n.m.unit}
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={`${a.title} progress`} aria-valuenow={Math.round(n.ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full" style={{ width: `${n.ratio * 100}%`, background: color }} />
              </div>
            </>
          )}
          <p className="mt-3 text-xs text-sub">
            Reward: <span className="text-text tabular-nums">+{xpFor(a)} XP</span>
          </p>
        </>
      )}
    </>
  );
}

const STANDING: Record<Standing, string> = {
  verified: 'Verified by the server · listed on your public profile.',
  account: 'Saved to your account · not verified, so your public profile leaves it out.',
  device: 'On this device · the server has not confirmed it, so your public profile leaves it out. Ranked English tests can be verified.',
};

const nodeLabel = (n: NodeView) =>
  n.state === 'hidden'
    ? `Undiscovered secret achievement ${n.key.slice('secret-'.length)}`
    : `${n.a.title}, ${branchTitle(n.a.branch)}, ${TIER_LABEL[n.a.tier]}, ${n.at ? 'unlocked' : n.m ? `locked, ${Math.floor(n.ratio * 100)}% there` : 'locked'}`;

// ---------------------------------------------------------------- the map (laptops and landscape tablets)
/** Below this the labels would shrink under ~9 px, so portrait tablets and phones get the trails instead. */
const MAP_MEDIA = '(min-width: 1024px)';
const W = 1000;
const H = 700;
const CX = W / 2;
const CY = H / 2;
const NODE_R = 27;
const CENTER_R = 58;
const ANGLE = { speed: 0, precision: -42, milestones: -90, records: -138, learning: 180, daily: 138, streak: 90, endurance: 42 } as const;
const ringR = (k: number) => 118 + (k - 1) * 72;
const at = (deg: number, r: number) => ({ x: CX + Math.cos((deg * Math.PI) / 180) * r * 1.13, y: CY + Math.sin((deg * Math.PI) / 180) * r * 0.82 });
// bridges sit between the paths they join; secrets float in the gaps, unconnected
const FIXED: Record<string, { x: number; y: number }> = {
  'combo-triple': at(-20, ringR(3)),
  'combo-renaissance': at(-114, ringR(3)),
  'secret-mirror': at(-66, 330),
  'secret-barely': at(21, 340),
  'secret-polyglot': at(66, 330),
  'secret-explorer': at(114, 330),
  'secret-comeback': at(159, 340),
  'secret-untouchable': at(-159, 340),
};

interface Edge {
  from: { x: number; y: number };
  to: { x: number; y: number };
  color: string;
  /** lit: the far end is unlocked; open: the near end is, so this is the next step; dark: neither */
  kind: 'lit' | 'open' | 'dark';
}

function layout(nodes: NodeView[]) {
  const pos = new Map<string, { x: number; y: number }>();
  const edges: Edge[] = [];
  const byId = new Map(nodes.map((n) => [n.a.id, n]));
  for (const b of BRANCHES) {
    const path = nodes.filter((n) => n.a.branch === b.id);
    path.forEach((n, i) => {
      const p = at(ANGLE[b.id], ringR(i + 1));
      pos.set(n.a.id, p);
      const prev = path[i - 1];
      const from = prev ? pos.get(prev.a.id)! : at(ANGLE[b.id], CENTER_R / 0.9);
      edges.push({ from, to: p, color: BRANCH_COLOR[b.id], kind: n.at ? 'lit' : !prev || prev.at ? 'open' : 'dark' });
    });
  }
  for (const [id, p] of Object.entries(FIXED)) pos.set(id, p);
  for (const n of nodes) {
    for (const link of n.a.links ?? []) {
      const parent = byId.get(link)!;
      edges.push({ from: pos.get(link)!, to: pos.get(n.a.id)!, color: BRANCH_COLOR[parent.a.branch], kind: n.at ? 'lit' : parent.at ? 'open' : 'dark' });
    }
  }
  return { pos, edges };
}

const ARROWS: Record<string, { x: number; y: number }> = { ArrowRight: { x: 1, y: 0 }, ArrowLeft: { x: -1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

/** The node an arrow key leads to: ahead in that direction, preferring the closest and the least off-axis. */
function neighbour(from: { x: number; y: number }, dir: { x: number; y: number }, pos: Map<string, { x: number; y: number }>, self: string): string | null {
  let best: string | null = null;
  let bestScore = Infinity;
  for (const [id, q] of pos) {
    if (id === self) continue;
    const dx = q.x - from.x;
    const dy = q.y - from.y;
    const ahead = dx * dir.x + dy * dir.y;
    if (ahead <= 1) continue;
    const score = ahead + 2.5 * Math.abs(dx * dir.y - dy * dir.x);
    if (score < bestScore) [best, bestScore] = [id, score];
  }
  return best;
}

function ProgressMap({ nodes, level, levelProgress, selected, onSelect }: { nodes: NodeView[]; level: number; levelProgress: number; selected: string | null; onSelect: (id: string | null) => void }) {
  const { pos, edges } = useMemo(() => layout(nodes), [nodes]);
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const current = nodes.find((n) => n.a.id === selected);
  const p = current && pos.get(current.a.id);
  // roving focus: one node is in the tab order (the open one, else the last one focused); arrows move between them
  const [active, setActive] = useState(nodes[0]!.a.id);
  const tabStop = selected ?? active;
  const keyOf = (id: string) => nodes.find((n) => n.a.id === id)!.key;
  const focusNode = (id: string) => {
    setActive(id);
    (document.getElementById(`node-${keyOf(id)}`) as SVGGElement | null)?.focus();
  };
  const close = (restoreFocus: boolean) => {
    if (!selected) return;
    onSelect(null);
    if (restoreFocus) focusNode(selected);
  };

  // opening moves focus into the details; Escape or the close button hand it back to the node
  useEffect(() => {
    if (selected) panel.current?.focus({ preventScroll: true });
  }, [selected]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(true);
    };
    const onPointer = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  });

  const onNodeKey = (e: ReactKeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (id === selected) close(true);
      else onSelect(id);
      return;
    }
    const dir = ARROWS[e.key];
    const next = dir ? neighbour(pos.get(id)!, dir, pos, id) : e.key === 'Home' ? nodes[0]!.a.id : e.key === 'End' ? nodes[nodes.length - 1]!.a.id : null;
    if (!dir && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    if (next) focusNode(next);
  };

  const ringC = 2 * Math.PI * (CENTER_R + 8);
  return (
    <section aria-label="Achievement map" className="hidden rounded-lg bg-surface p-4 lg:block lg:p-6">
      <p id="achievement-map-help" className="sr-only">
        Use the arrow keys to move between achievements, Enter to open one, and Escape to close it.
      </p>
      <div ref={wrap} className="relative mx-auto max-w-[1100px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full select-none" role="group" aria-label="Achievement paths branching from your frog" aria-describedby="achievement-map-help">
          <rect width={W} height={H} fill="transparent" onClick={() => close(false)} />
          {edges.map((e, i) => (
            <line
              key={i}
              x1={e.from.x}
              y1={e.from.y}
              x2={e.to.x}
              y2={e.to.y}
              stroke={e.kind === 'dark' ? 'var(--ft-sub)' : e.color}
              strokeOpacity={e.kind === 'lit' ? 0.9 : e.kind === 'open' ? 0.55 : 0.25}
              strokeWidth={e.kind === 'lit' ? 3 : 2}
              strokeDasharray={e.kind === 'lit' ? undefined : '1 7'}
              strokeLinecap="round"
            />
          ))}

          {/* you: the frog on its pad, ringed by progress to the next level */}
          <g aria-hidden="true">
            <circle cx={CX} cy={CY} r={CENTER_R + 8} fill="none" stroke="var(--ft-surface-2)" strokeWidth={4} />
            <circle cx={CX} cy={CY} r={CENTER_R + 8} fill="none" stroke="var(--ft-brand)" strokeWidth={4} strokeLinecap="round" strokeDasharray={`${levelProgress * ringC} ${ringC}`} transform={`rotate(-90 ${CX} ${CY})`} />
            <path d={`M${CX} ${CY}L${CX + CENTER_R * Math.cos(-1.01)} ${CY + CENTER_R * Math.sin(-1.01)}A${CENTER_R} ${CENTER_R} 0 1 1 ${CX + CENTER_R * Math.cos(-1.6)} ${CY + CENTER_R * Math.sin(-1.6)}Z`} fill="var(--ft-brand)" fillOpacity={0.14} stroke="var(--ft-brand)" strokeOpacity={0.6} strokeWidth={1.5} />
            {[150, 200, 250, 320, 20, 75].map((deg) => (
              <line key={deg} x1={CX} y1={CY} x2={CX + Math.cos((deg * Math.PI) / 180) * (CENTER_R - 6)} y2={CY + Math.sin((deg * Math.PI) / 180) * (CENTER_R - 6)} stroke="var(--ft-brand)" strokeOpacity={0.18} strokeWidth={1} />
            ))}
            <image href="/favicon.svg" x={CX - 26} y={CY - 26} width={52} height={46} />
            <rect x={CX - 26} y={CY + CENTER_R - 4} width={52} height={22} rx={11} fill="var(--ft-brand)" />
            <text x={CX} y={CY + CENTER_R + 11} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ft-bg)">
              LV {level}
            </text>
          </g>

          {nodes.map((n) => (
            <MapNode
              key={n.a.id}
              n={n}
              {...pos.get(n.a.id)!}
              selected={n.a.id === selected}
              tabbable={n.a.id === tabStop}
              onSelect={() => (n.a.id === selected ? close(false) : onSelect(n.a.id))}
              onFocus={() => setActive(n.a.id)}
              onKeyDown={(e) => onNodeKey(e, n.a.id)}
            />
          ))}
        </svg>

        {current && p && (
          <div
            ref={panel}
            id="achievement-details"
            role="region"
            tabIndex={-1}
            aria-live="polite"
            aria-labelledby="achievement-details-title"
            className="animate-fade-in absolute z-10 w-64 rounded-lg border bg-bg/95 p-4 shadow-xl backdrop-blur-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-text/60"
            style={{
              left: `${(p.x / W) * 100}%`,
              top: `${(p.y / H) * 100}%`,
              borderColor: current.state === 'hidden' ? 'var(--ft-surface-2)' : BRANCH_COLOR[current.a.branch],
              transform: `translate(${p.x > CX ? 'calc(-100% - 2.25rem)' : '2.25rem'}, ${p.y > H * 0.55 ? 'calc(-100% + 1.5rem)' : '-1.5rem'})`,
            }}
          >
            <button type="button" onClick={() => close(true)} aria-label="Close details" className="absolute top-2 right-2 rounded p-1 text-sub hover:text-text focus-visible:outline-2 focus-visible:outline-brand">
              <X size={14} aria-hidden="true" />
            </button>
            <Detail n={current} headingId="achievement-details-title" />
          </div>
        )}
      </div>
      <Legend />
    </section>
  );
}

function MapNode({ n, x, y, selected, tabbable, onSelect, onFocus, onKeyDown }: { n: NodeView; x: number; y: number; selected: boolean; tabbable: boolean; onSelect: () => void; onFocus: () => void; onKeyDown: (e: ReactKeyboardEvent) => void }) {
  const color = n.a.branch === 'combo' ? 'var(--ft-text)' : BRANCH_COLOR[n.a.branch];
  const ring = NODE_R + 5;
  const c = 2 * Math.PI * ring;
  const glow = n.at && (n.a.tier === 'legendary' || n.a.secret) ? { filter: `drop-shadow(0 0 9px ${BRANCH_COLOR[n.a.branch]})` } : undefined;
  return (
    <g
      id={`node-${n.key}`}
      className="ach-node"
      role="button"
      tabIndex={tabbable ? 0 : -1}
      aria-label={nodeLabel(n)}
      aria-pressed={selected}
      aria-controls={selected ? 'achievement-details' : undefined}
      data-state={n.state}
      onClick={onSelect}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
    >
      {n.fresh && <circle className="ach-ripple" cx={x} cy={y} r={NODE_R} fill="none" stroke={BRANCH_COLOR[n.a.branch]} strokeWidth={2} />}
      <circle className="ach-ring" cx={x} cy={y} r={NODE_R + 9} fill="none" stroke="var(--ft-text)" strokeWidth={2} />
      {n.at && TIER_RANK[n.a.tier] > 0 && <circle cx={x} cy={y} r={ring} fill="none" stroke={color} strokeOpacity={[0, 0.35, 0.7, 1][TIER_RANK[n.a.tier]]} strokeWidth={1.5} />}
      {n.state === 'locked' && n.ratio > 0 && (
        <>
          <circle cx={x} cy={y} r={ring} fill="none" stroke={color} strokeOpacity={0.14} strokeWidth={2.5} />
          <circle cx={x} cy={y} r={ring} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={`${n.ratio * c} ${c}`} transform={`rotate(-90 ${x} ${y})`} />
        </>
      )}
      <g className="ach-pad" style={glow}>
        <Pad a={n.a} cx={x} cy={y} r={NODE_R} state={n.state} />
        {n.at && n.a.secret && <path d={`M${x + 19} ${y - 27}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`} fill={BRANCH_COLOR.secret} />}
        <text x={x} y={y + 3.8} textAnchor="middle" fontSize={n.state === 'hidden' ? 15 : 10.5} fontWeight={700} fill={n.at ? '#14181c' : n.state === 'hidden' ? 'var(--ft-sub)' : 'var(--ft-text)'} fillOpacity={n.at ? 1 : 0.85} aria-hidden="true">
          {n.state === 'hidden' ? '?' : n.a.short}
        </text>
      </g>
    </g>
  );
}

function Legend() {
  return (
    <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-sub" aria-label="Paths">
      {BRANCHES.map((b) => (
        <li key={b.id} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: BRANCH_COLOR[b.id] }} aria-hidden="true" />
          {b.title}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-full border border-dashed border-sub" aria-hidden="true" />
        Secret
      </li>
    </ul>
  );
}

// ---------------------------------------------------------------- phones and portrait tablets: each path as a vertical trail
function Trails({ nodes, selected }: { nodes: NodeView[]; selected: string | null }) {
  const groups = [
    ...BRANCHES.map((b) => ({ id: b.id, title: b.title, color: BRANCH_COLOR[b.id], items: nodes.filter((n) => n.a.branch === b.id) })),
    { id: 'combo', title: 'Combos', color: BRANCH_COLOR.combo, items: nodes.filter((n) => n.a.branch === 'combo') },
    { id: 'secret', title: 'Secrets', color: BRANCH_COLOR.secret, items: nodes.filter((n) => n.a.branch === 'secret') },
  ];
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:hidden" aria-label="Achievement paths">
      {groups.map((g) => (
        <Card key={g.id}>
          <h2 className="mb-3 flex items-center justify-between text-sm font-medium">
            <span className="flex items-center gap-2 text-text">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.color }} aria-hidden="true" />
              {g.title}
            </span>
            <span className="text-xs text-sub tabular-nums">
              {g.items.filter((n) => n.at).length} / {g.items.length}
            </span>
          </h2>
          <ol className="relative">
            {g.items.map((n, i) => (
              <li key={n.a.id} id={`row-${n.key}`} data-state={n.state} className={`relative flex gap-3 pb-4 last:pb-0 ${selected === n.a.id ? 'rounded-lg outline outline-1 outline-offset-4 outline-sub/40' : ''}`}>
                {i < g.items.length - 1 && <span className="absolute top-11 bottom-0 left-[19px] w-0.5 rounded" style={{ background: n.at ? g.color : 'var(--ft-surface-2)' }} aria-hidden="true" />}
                <PadBadge a={n.a} state={n.state} />
                <div className="min-w-0 flex-1">
                  <Detail n={n} />
                </div>
              </li>
            ))}
          </ol>
        </Card>
      ))}
    </div>
  );
}
