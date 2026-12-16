import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { LocateFixed, Minus, Plus, X } from 'lucide-react';
import { Card, PageTitle } from '../components/ui';
import { Pad, PadBadge } from '../components/LilyPad';
import { BRANCH_COLOR, branchTitle, type PadState } from '../components/achievementStyle';
import { CENTER_R, MAP_BOUNDS, MAP_LINKS, MAP_POS, NODE_EXTENT, NODE_R, pathStart, type Point } from '../domain/achievementMap';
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
    document.getElementById('achievement-map')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); // the map then brings the node into view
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

// ---------------------------------------------------------------- the map: a pannable, zoomable canvas
/** screen = world × k + (x, y), in CSS px of the map viewport; the frog is at world (0, 0) */
interface View {
  x: number;
  y: number;
  k: number;
}
/** the first view never starts smaller than this: below it labels drop under ~8.5 px */
const READABLE = 0.8;
const MAX_ZOOM = 2.4;
const ZOOM_STEP = 1.4;
/** how far a press may wander before it becomes a drag (and stops being a click) */
const DRAG_SLOP = 5;
/** before the viewport is measured (and in tests) */
const FALLBACK = { w: 1000, h: 640 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fitZoom = (w: number, h: number) => Math.min(w / (MAP_BOUNDS.maxX - MAP_BOUNDS.minX), h / (MAP_BOUNDS.maxY - MAP_BOUNDS.minY));
const zoomRange = (w: number, h: number) => [Math.min(fitZoom(w, h), READABLE) * 0.9, MAX_ZOOM] as const;

/** The opening view: the whole map if it fits at a readable size, else your frog in the middle at that size. */
function homeView(w: number, h: number): View {
  const fit = fitZoom(w, h);
  if (fit >= READABLE) {
    const k = Math.min(fit, 1);
    return { k, x: w / 2 - ((MAP_BOUNDS.minX + MAP_BOUNDS.maxX) / 2) * k, y: h / 2 - ((MAP_BOUNDS.minY + MAP_BOUNDS.maxY) / 2) * k };
  }
  return { k: READABLE, x: w / 2, y: h / 2 };
}
/** Zoom stays in range, and the middle of the viewport stays over the map, so it can never be dragged out of sight. */
function clampView(v: View, w: number, h: number): View {
  const k = clamp(v.k, ...zoomRange(w, h));
  const cx = clamp((w / 2 - v.x) / v.k, MAP_BOUNDS.minX, MAP_BOUNDS.maxX);
  const cy = clamp((h / 2 - v.y) / v.k, MAP_BOUNDS.minY, MAP_BOUNDS.maxY);
  return k === v.k && cx === (w / 2 - v.x) / v.k && cy === (h / 2 - v.y) / v.k ? v : { k, x: w / 2 - cx * k, y: h / 2 - cy * k };
}
/** zoom to k keeping the world point under screen point (px, py) where it is */
const zoomAbout = (v: View, k: number, px: number, py: number): View => ({ k, x: px - (px - v.x) * (k / v.k), y: py - (py - v.y) * (k / v.k) });

/**
 * Pan and zoom state for the map viewport. Drags and pinches follow the pointer exactly; wheel, buttons and
 * keyboard ease towards their target (moving x, y and k together keeps the point under the cursor still).
 */
function useCanvas() {
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState(FALLBACK);
  const [view, setView] = useState(() => homeView(FALLBACK.w, FALLBACK.h));
  const [dragging, setDragging] = useState(false);
  const r = useRef({ size: FALLBACK, cur: view, target: view, frame: 0, measured: false });

  const api = useMemo(() => {
    const st = r.current;
    const hasRaf = typeof requestAnimationFrame === 'function';
    const nextFrame = (cb: () => void) => (hasRaf ? requestAnimationFrame(cb) : (setTimeout(cb, 16) as unknown as number));
    const show = (v: View) => {
      st.cur = v;
      setView(v);
    };
    const step = () => {
      const { cur, target } = st;
      const done = Math.abs(target.k - cur.k) < 1e-4 && Math.abs(target.x - cur.x) < 0.3 && Math.abs(target.y - cur.y) < 0.3;
      show(done ? target : { k: cur.k + (target.k - cur.k) * 0.25, x: cur.x + (target.x - cur.x) * 0.25, y: cur.y + (target.y - cur.y) * 0.25 });
      st.frame = done ? 0 : nextFrame(step);
    };
    /** move to v: at once (following a finger) or eased */
    const go = (v: View, smooth = true) => {
      const c = clampView(v, st.size.w, st.size.h);
      st.target = c;
      if (!smooth) {
        if (st.frame) (hasRaf ? cancelAnimationFrame : clearTimeout)(st.frame);
        st.frame = 0;
        show(c);
      } else if (!st.frame) st.frame = nextFrame(step);
    };
    const zoomBy = (f: number, px = st.size.w / 2, py = st.size.h / 2) => go(zoomAbout(st.target, st.target.k * f, px, py));
    /** bring a world point into view (with room around it), centring it if it is off screen */
    const reveal = (p: Point, room = NODE_EXTENT + 16) => {
      const { w, h } = st.size;
      const t = st.target;
      const [sx, sy] = [p.x * t.k + t.x, p.y * t.k + t.y];
      const m = room * t.k;
      if (sx < m || sx > w - m || sy < m || sy > h - m) go({ ...t, x: w / 2 - p.x * t.k, y: h / 2 - p.y * t.k });
    };
    return { show, go, zoomBy, reveal, home: () => go(homeView(st.size.w, st.size.h)) };
  }, []);

  // measure the viewport: the first size opens on the home view, later ones keep the same spot in the middle
  useEffect(() => {
    const el = svg.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const st = r.current;
    const ro = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e!.contentRect;
      if (!w || !h) return;
      const old = st.size;
      st.size = { w, h };
      setSize(st.size);
      if (!st.measured) {
        st.measured = true;
        return api.go(homeView(w, h), false);
      }
      const v = st.target;
      api.go({ k: v.k, x: v.x + (w - old.w) / 2, y: v.y + (h - old.h) / 2 }, false);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [api]);

  // wheel and trackpad: zoom about the pointer (a pinch arrives as a wheel event with ctrlKey). Not passive, so
  // the page does not scroll underneath while the pointer is over the map.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const b = el.getBoundingClientRect();
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? b.height : 1);
      api.zoomBy(Math.exp(-px * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - b.left, e.clientY - b.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [api]);

  // drag with one pointer (mouse, pen or finger), pinch with two; a press that moved never counts as a click
  const g = useRef<{ pts: Map<number, Point>; start: View; at: Point; spread: number; moved: boolean; swallow: boolean }>({ pts: new Map(), start: view, at: { x: 0, y: 0 }, spread: 1, moved: false, swallow: false });
  const local = (e: ReactPointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  const anchor = () => {
    const pts = [...g.current.pts.values()];
    g.current.start = r.current.cur;
    g.current.at = pts.length > 1 ? { x: (pts[0]!.x + pts[1]!.x) / 2, y: (pts[0]!.y + pts[1]!.y) / 2 } : pts[0]!;
    g.current.spread = pts.length > 1 ? Math.max(1, Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y)) : 1;
  };
  const handlers = {
    onPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (g.current.pts.size === 0) [g.current.moved, g.current.swallow] = [false, false];
      g.current.pts.set(e.pointerId, local(e));
      anchor();
    },
    onPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => {
      const s = g.current;
      if (!s.pts.has(e.pointerId)) return;
      s.pts.set(e.pointerId, local(e));
      const pts = [...s.pts.values()];
      const at = pts.length > 1 ? { x: (pts[0]!.x + pts[1]!.x) / 2, y: (pts[0]!.y + pts[1]!.y) / 2 } : pts[0]!;
      if (!s.moved) {
        if (pts.length < 2 && Math.hypot(at.x - s.at.x, at.y - s.at.y) < DRAG_SLOP) return;
        s.moved = true;
        setDragging(true);
        // capture only once it is a drag: capturing on press would retarget the click away from the node
        for (const id of s.pts.keys()) {
          try {
            svg.current?.setPointerCapture?.(id);
          } catch {
            // that pointer already ended (or was never active): nothing to capture
          }
        }
      }
      const k = pts.length > 1 ? s.start.k * (Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) / s.spread) : s.start.k;
      const z = zoomAbout(s.start, k, s.at.x, s.at.y);
      api.go({ k, x: z.x + at.x - s.at.x, y: z.y + at.y - s.at.y }, false);
    },
    onPointerUp: (e: ReactPointerEvent<SVGSVGElement>) => {
      const s = g.current;
      if (!s.pts.delete(e.pointerId)) return;
      if (s.moved) s.swallow = true;
      if (s.pts.size) anchor();
      else setDragging(false);
    },
    onClickCapture: (e: ReactMouseEvent) => {
      if (!g.current.swallow) return;
      g.current.swallow = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
  return { svg, size, view, dragging, handlers: { ...handlers, onPointerCancel: handlers.onPointerUp }, ...api };
}

function ProgressMap({ nodes, level, levelProgress, selected, onSelect }: { nodes: NodeView[]; level: number; levelProgress: number; selected: string | null; onSelect: (id: string | null) => void }) {
  const byId = useMemo(() => new Map(nodes.map((n) => [n.a.id, n])), [nodes]);
  const edges = useMemo(
    () =>
      MAP_LINKS.map((l) => {
        const to = byId.get(l.to)!;
        const from = l.from ? byId.get(l.from)! : null;
        return { from: from ? MAP_POS.get(from.a.id)! : pathStart(l.to), to: MAP_POS.get(l.to)!, color: BRANCH_COLOR[l.colorOf], kind: to.at ? 'lit' : !from || from.at ? 'open' : 'dark' };
      }),
    [byId],
  );
  const { svg, size, view, dragging, handlers, zoomBy, reveal, home } = useCanvas();
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const current = selected ? byId.get(selected) : undefined;
  // roving focus: one node is in the tab order (the open one, else the last one focused); arrows move between them
  const [active, setActive] = useState(nodes[0]!.a.id);
  const tabStop = selected ?? active;
  const focusNode = (id: string) => {
    setActive(id);
    reveal(MAP_POS.get(id)!);
    (document.getElementById(`node-${byId.get(id)!.key}`) as SVGGElement | null)?.focus({ preventScroll: true });
  };
  const close = (restoreFocus: boolean) => {
    if (!selected) return;
    onSelect(null);
    if (restoreFocus) focusNode(selected);
  };

  // opening moves focus into the details and brings the node into view; Escape or close hand focus back to the node
  useEffect(() => {
    if (!selected) return;
    reveal(MAP_POS.get(selected)!, NODE_EXTENT + 40);
    panel.current?.focus({ preventScroll: true });
  }, [selected, reveal]);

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
    const zoom = { '+': ZOOM_STEP, '=': ZOOM_STEP, '-': 1 / ZOOM_STEP }[e.key];
    if (zoom || e.key === '0') {
      e.preventDefault();
      return zoom ? zoomBy(zoom) : home();
    }
    const dir = ARROWS[e.key];
    const next = dir ? neighbour(MAP_POS.get(id)!, dir, MAP_POS, id) : e.key === 'Home' ? nodes[0]!.a.id : e.key === 'End' ? nodes[nodes.length - 1]!.a.id : null;
    if (!dir && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    if (next) focusNode(next);
  };

  const [lo, hi] = zoomRange(size.w, size.h);
  const ringC = 2 * Math.PI * (CENTER_R + 8);
  return (
    <section id="achievement-map" aria-label="Achievement map" className="rounded-lg bg-surface p-2 sm:p-4 lg:p-6">
      <p id="achievement-map-help" className="sr-only">
        Drag to move around the map, and scroll or pinch to zoom. Use the arrow keys to move between achievements, Enter to open one, Escape to close it, plus and minus to zoom, and 0 to reset the view.
      </p>
      <div ref={wrap} className="relative h-[min(72vh,760px)] min-h-[380px] overflow-hidden rounded-md">
        <svg
          ref={svg}
          className={`absolute inset-0 block h-full w-full touch-none select-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          role="group"
          aria-label="Achievement paths branching from your frog"
          aria-describedby="achievement-map-help"
          {...handlers}
        >
          <rect width="100%" height="100%" fill="transparent" onClick={() => close(false)} />
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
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
              <circle r={CENTER_R + 8} fill="none" stroke="var(--ft-surface-2)" strokeWidth={4} />
              <circle r={CENTER_R + 8} fill="none" stroke="var(--ft-brand)" strokeWidth={4} strokeLinecap="round" strokeDasharray={`${levelProgress * ringC} ${ringC}`} transform="rotate(-90)" />
              <path d={`M0 0L${CENTER_R * Math.cos(-1.01)} ${CENTER_R * Math.sin(-1.01)}A${CENTER_R} ${CENTER_R} 0 1 1 ${CENTER_R * Math.cos(-1.6)} ${CENTER_R * Math.sin(-1.6)}Z`} fill="var(--ft-brand)" fillOpacity={0.14} stroke="var(--ft-brand)" strokeOpacity={0.6} strokeWidth={1.5} />
              {[150, 200, 250, 320, 20, 75].map((deg) => (
                <line key={deg} x2={Math.cos((deg * Math.PI) / 180) * (CENTER_R - 6)} y2={Math.sin((deg * Math.PI) / 180) * (CENTER_R - 6)} stroke="var(--ft-brand)" strokeOpacity={0.18} strokeWidth={1} />
              ))}
              <image href="/favicon.svg" x={-26} y={-26} width={52} height={46} />
              <rect x={-26} y={CENTER_R - 4} width={52} height={22} rx={11} fill="var(--ft-brand)" />
              <text y={CENTER_R + 11} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--ft-bg)">
                LV {level}
              </text>
            </g>

            {nodes.map((n) => (
              <MapNode
                key={n.a.id}
                n={n}
                {...MAP_POS.get(n.a.id)!}
                selected={n.a.id === selected}
                tabbable={n.a.id === tabStop}
                onSelect={() => (n.a.id === selected ? close(false) : onSelect(n.a.id))}
                onFocus={() => {
                  setActive(n.a.id);
                  reveal(MAP_POS.get(n.a.id)!);
                }}
                onKeyDown={(e) => onNodeKey(e, n.a.id)}
              />
            ))}
          </g>
        </svg>

        <div className="absolute right-2 bottom-2 flex flex-col overflow-hidden rounded-md border border-surface-2 bg-bg/80 backdrop-blur-sm">
          {[
            { label: 'Zoom in', icon: Plus, run: () => zoomBy(ZOOM_STEP), off: view.k >= hi - 1e-3 },
            { label: 'Zoom out', icon: Minus, run: () => zoomBy(1 / ZOOM_STEP), off: view.k <= lo + 1e-3 },
            { label: 'Reset view', icon: LocateFixed, run: home, off: false },
          ].map(({ label, icon: Icon, run, off }) => (
            <button key={label} type="button" onClick={run} disabled={off} aria-label={label} title={label} className="p-2 text-sub transition-colors hover:text-text focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand disabled:opacity-40 disabled:hover:text-sub">
              <Icon size={16} aria-hidden="true" />
            </button>
          ))}
        </div>

        {current && <DetailsPanel n={current} at={MAP_POS.get(current.a.id)!} view={view} size={size} panelRef={panel} onClose={() => close(true)} />}
      </div>
      <Legend />
    </section>
  );
}

/** The open achievement's details, beside its node wherever the map has moved it (across the bottom on phones). */
function DetailsPanel({ n, at, view, size, panelRef, onClose }: { n: NodeView; at: Point; view: View; size: { w: number; h: number }; panelRef: RefObject<HTMLDivElement | null>; onClose: () => void }) {
  const PANEL_W = 256;
  const [sx, sy] = [at.x * view.k + view.x, at.y * view.k + view.y];
  const gap = NODE_EXTENT * view.k + 12;
  const narrow = size.w < PANEL_W * 2 + 48;
  const place: CSSProperties = narrow
    ? { left: 8, right: 8, bottom: 8 }
    : {
        left: clamp(sx < size.w / 2 ? sx + gap : sx - gap - PANEL_W, 8, size.w - PANEL_W - 8),
        width: PANEL_W,
        ...(sy < size.h / 2 ? { top: Math.max(8, sy - 24) } : { bottom: Math.max(8, size.h - sy - 24) }),
      };
  return (
    <div
      ref={panelRef}
      id="achievement-details"
      role="region"
      tabIndex={-1}
      aria-live="polite"
      aria-labelledby="achievement-details-title"
      className="animate-fade-in absolute z-10 max-h-[calc(100%-16px)] overflow-y-auto rounded-lg border bg-bg/95 p-4 shadow-xl backdrop-blur-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-text/60"
      style={{ ...place, borderColor: n.state === 'hidden' ? 'var(--ft-surface-2)' : BRANCH_COLOR[n.a.branch] }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button type="button" onClick={onClose} aria-label="Close details" className="absolute top-2 right-2 rounded p-1 text-sub hover:text-text focus-visible:outline-2 focus-visible:outline-brand">
        <X size={14} aria-hidden="true" />
      </button>
      <Detail n={n} headingId="achievement-details-title" />
    </div>
  );
}

const ARROWS: Record<string, Point> = { ArrowRight: { x: 1, y: 0 }, ArrowLeft: { x: -1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

/** The node an arrow key leads to: ahead in that direction, preferring the closest and the least off-axis. */
function neighbour(from: Point, dir: Point, pos: Map<string, Point>, self: string): string | null {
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
        {n.at && n.a.secret && <path d={`M${x + NODE_R * 0.7} ${y - NODE_R}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`} fill={BRANCH_COLOR.secret} />}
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
