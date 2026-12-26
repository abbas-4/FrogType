// After a guest's test: an invitation to claim a name, drawn from the spotlight cards W7 (day), W8 (night) and
// W9 (golden hour). The rank is where this result would sit on the board the Leaderboards page shows; guest results
// never rank, so it is only ever "would".
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import { onRankedBoard, placeOnBoard, RANKED_ACCURACY, spotlightTheme, type Placement, type SpotlightTheme } from '../domain/leaderboard';
import { modeLabel } from '../domain/format';
import { useUsernameStatus } from '../hooks/useUsernameStatus';
import { BOARD_SIZE, checkUsername, getLeaderboard, usernameProblem, type LeaderboardRow } from '../services/social';
import { useProgress } from '../state/store';
import type { TestResult } from '../types';

/** Long enough to take in the results first. */
const OPEN_DELAY_MS = 900;
/** A slow leaderboard never holds the card back longer than this; it then opens without a rank. */
const BOARD_TIMEOUT_MS = 2500;

/** Results already invited for: StrictMode, a remount or a repeated completion never opens a second card. */
const invited = new Set<string>();

interface Palette {
  card: string;
  border: string;
  eyebrow: string;
  accent: string;
  ring: string;
  pad: [string, string];
  padSmall: [string, string];
  padBase: string;
  padCenter: string;
  rim: string;
  row: string;
  button: string;
  buttonGlow?: string;
  padGlow?: string;
  fireflies?: boolean;
}

const PALETTES: Record<SpotlightTheme, Palette> = {
  day: {
    card: 'linear-gradient(180deg, #223f3a, #1a302d)',
    border: '#2c4b45',
    eyebrow: '#e2b714',
    accent: '#34d36b',
    ring: 'rgba(52,211,107,0.35)',
    pad: ['#9af3b4', '#38a661'],
    padSmall: ['#70c78a', '#2d7a4a'],
    padBase: '#1b5434',
    padCenter: '#1f5c38',
    rim: 'rgba(255,255,255,0.35)',
    row: 'rgba(0,0,0,0.18)',
    button: '#34d36b',
  },
  golden: {
    card: 'radial-gradient(ellipse at 50% 0%, rgba(255,190,110,0.22), transparent 60%), linear-gradient(180deg, #2b2a22, #1d2925)',
    border: '#3d3a2c',
    eyebrow: '#ffcf7a',
    accent: '#34d36b',
    ring: 'rgba(255,214,140,0.35)',
    pad: ['#c7f09a', '#4f9a4a'],
    padSmall: ['#93c574', '#3d763c'],
    padBase: '#2c4721',
    padCenter: '#2d4d24',
    rim: 'rgba(255,222,150,0.50)',
    row: 'rgba(0,0,0,0.2)',
    button: '#34d36b',
  },
  night: {
    card: 'linear-gradient(180deg, #12263a, #0c1824)',
    border: '#1d3247',
    eyebrow: '#ffe58a',
    accent: '#6dffa4',
    ring: 'rgba(109,255,164,0.35)',
    pad: ['#4fb87e', '#1a5a38'],
    padSmall: ['#2f6e4d', '#123826'],
    padBase: '#0b2419',
    padCenter: '#0e2c1e',
    rim: 'rgba(190,215,255,0.40)',
    row: 'rgba(255,255,255,0.04)',
    button: '#6dffa4',
    buttonGlow: '0 0 22px rgba(109,255,164,0.35)',
    padGlow: 'drop-shadow(0 0 14px rgba(109,255,164,0.35))',
    fireflies: true,
  },
};

// The pad from the design files, in a 200×200 box centred on (100, 100).
const PAD =
  'M100 100L147.9 23.4L154.5 25.1L160.5 28L165.4 32.3L169.4 37.5L173.2 42.8L177.2 48L181.1 53.2L184.1 59L185.7 65.4L185.9 72.1L185.8 78.6L186.5 84.7L188.7 90.7L191.7 96.8L194.1 103.3L194.7 110L193.3 116.5L190.7 122.6L187.9 128.6L185.5 134.5L183.1 140.5L179.9 146.1L175.6 151L170.6 155.2L165.7 159.2L161.6 163.8L158.3 169.5L154.9 175.6L150.6 181L145 184.7L138.5 186.4L131.7 187.1L125.2 187.8L118.9 189L112.7 190.4L106.4 191.1L100 190.7L93.7 189.4L87.6 188.3L81.3 188.1L74.5 188.8L67.6 189.1L60.9 187.9L55.1 184.5L50.4 179.5L46.3 173.9L42.2 168.9L37.6 164.6L32.7 160.6L28.2 156.1L24.6 150.8L21.7 145.2L18.7 139.6L15.1 134.3L10.9 129L7.2 123.1L5.3 116.7L5.7 109.9L7.8 103.2L10.2 96.9L11.7 90.7L12.1 84.5L12.1 78.1L12.9 71.7L14.9 65.6L17.7 59.9L20.6 54.1L23.1 48.1L25.6 41.9L29 36L33.8 31.5L40 28.5L46.8 26.7L53.1 25L58.6 22.2L63.6 18.3L68.8 14.2L74.5 10.9L80.7 9L87.1 8.2L93.5 7.6Z';
const RIM =
  'M21.7 145.2L18.7 139.6L15.1 134.3L10.9 129L7.2 123.1L5.3 116.7L5.7 109.9L7.8 103.2L10.2 96.9L11.7 90.7L12.1 84.5L12.1 78.1L12.9 71.7L14.9 65.6L17.7 59.9L20.6 54.1L23.1 48.1L25.6 41.9L29 36L33.8 31.5L40 28.5L46.8 26.7L53.1 25L58.6 22.2L63.6 18.3L68.8 14.2L74.5 10.9L80.7 9Z';
const VEINS =
  'M100 100Q139.8 77 161.3 48.6M100 100Q146 98.4 178.3 83.4M100 100Q141.3 120.2 176.9 122.1M100 100Q127 137.2 157.5 155.6M100 100Q106.4 145.6 124.7 176.1M100 100Q84.3 143.2 86.1 178.8M100 100Q65.8 130.8 50.7 163M100 100Q55.4 111.1 26.9 132.5M100 100Q55.4 88.9 20.2 94.4M100 100Q65.8 69.2 32.2 57.6M100 100Q84.3 56.8 60 30.7';
const TWIGS =
  'M142.6 70.2L152 52.5M142.6 70.2L161.6 64M151.6 93.7L168.2 82.5M151.6 93.7L171.3 97.1M148.5 118.6L168.4 116.5M148.5 118.6L164.3 130.9M134.1 139.2L152.7 146.7M134.1 139.2L142.2 157.5M111.7 150.7L124.6 166M111.7 150.7L110.3 170.6M86.5 150.2L90.7 169.8M86.5 150.2L75.9 167.2M64.5 138L59 157.3M64.5 138L47.2 148M50.8 116.9L36.9 131.3M50.8 116.9L30.8 117.6M48.6 91.9L29.6 98M48.6 91.9L30.7 83.1M58.5 68.7L38.8 65.2M58.5 68.7L46.7 52.5M78 52.9L62.3 40.6M78 52.9L75.2 33.1';
const INSET = (k: number) => `translate(100 100) scale(${k}) translate(-100 -100)`;

/** Fireflies on the night card, as % of the card: left, top. */
const FIREFLIES = [
  [7.7, 10],
  [90.4, 16],
  [5.4, 53],
  [92.3, 49],
  [2.7, 76],
  [88.5, 94],
];

function PadArt({ p, big = false }: { p: Palette; big?: boolean }) {
  const id = useId();
  const [hi, lo] = big ? p.pad : p.padSmall;
  return (
    <svg viewBox="0 0 200 200" className="absolute inset-0 size-full overflow-visible" style={big ? { filter: p.padGlow } : undefined} aria-hidden="true">
      <defs>
        <radialGradient id={`${id}f`} cx="38%" cy="32%" r="78%">
          <stop offset="0" stopColor={hi} />
          <stop offset="1" stopColor={lo} />
        </radialGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="rgba(255,255,255,0.16)" />
          <stop offset="0.5" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
        <filter id={`${id}b`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <path d={PAD} transform="translate(7 9)" fill="rgba(0,0,0,0.45)" filter={`url(#${id}b)`} />
      <path d={PAD} fill={p.padBase} />
      <g transform={INSET(0.93)}>
        <path d={PAD} fill={`url(#${id}f)`} />
        <path d={PAD} fill={`url(#${id}s)`} />
      </g>
      <g fill="none" strokeLinecap="round">
        <path d={VEINS} stroke="rgba(228,255,236,0.32)" strokeWidth="2.6" />
        <path d={TWIGS} stroke="rgba(228,255,236,0.16)" strokeWidth="1.6" />
        <path d={RIM} transform={INSET(0.9)} stroke={p.rim} strokeWidth="2.5" />
      </g>
      <circle cx="100" cy="100" r="5" fill={p.padCenter} />
      <circle cx="134" cy="66" r="7" fill="rgba(255,255,255,0.55)" />
      <circle cx="132" cy="64" r="2.4" fill="#fff" />
      <circle cx="62" cy="128" r="4.5" fill="rgba(255,255,255,0.45)" />
      <circle cx="61" cy="127" r="1.5" fill="#fff" />
      {big && <Lotus />}
    </svg>
  );
}

function Lotus() {
  const id = useId();
  return (
    <g transform="translate(150 138) scale(0.9)">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#e2306f" />
          <stop offset="1" stopColor="#ff9cc0" />
        </linearGradient>
      </defs>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <ellipse key={a} cy="-17" rx="9" ry="19" fill={`url(#${id})`} stroke="rgba(160,20,70,0.35)" strokeWidth="1" transform={`rotate(${a})`} />
      ))}
      {[22, 82, 142, 202, 262, 322].map((a) => (
        <ellipse key={a} cy="-11" rx="6.5" ry="13" fill="#ffc2d8" transform={`rotate(${a})`} />
      ))}
      <circle r="7" fill="#ffd36b" />
      <circle cx="-2" cy="-2" r="1.6" fill="#e0a52a" />
      <circle cx="2.5" cy="1" r="1.6" fill="#e0a52a" />
    </g>
  );
}

function Frog() {
  return (
    <svg viewBox="8 12 184 134" className="h-auto w-full" aria-hidden="true">
      <g fill="#34D36B">
        <circle cx="58" cy="50" r="36" />
        <circle cx="142" cy="50" r="36" />
        <rect x="10" y="50" width="180" height="94" rx="47" />
      </g>
      <path d="M46 50A14 14 0 0 0 74 50ZM130 50A14 14 0 0 0 158 50Z" fill="#0B1F14" />
      <path d="M78 104Q100 116 122 104" fill="none" stroke="#0B1F14" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

function Neighbour({ row, rank, up = false, p }: { row: LeaderboardRow; rank: number; up?: boolean; p: Palette }) {
  const Chevron = up ? ChevronUp : ChevronDown;
  return (
    <li className="grid h-10 grid-cols-[22px_30px_52px_minmax(0,1fr)_56px] items-center gap-1 rounded-lg px-3 text-[13px]" style={{ background: p.row }}>
      <span className="sr-only">{up ? 'Above you:' : 'Below you:'}</span>
      <Chevron size={14} className="text-[#858e93]" aria-hidden="true" />
      <span className="relative size-[22px]">
        <PadArt p={p} />
      </span>
      <span className="text-left text-[#a3abb0]">#{rank}</span>
      <span className="truncate text-left">{row.username}</span>
      <span className="text-right tabular-nums">{Number(row.wpm).toFixed(1)}</span>
    </li>
  );
}

/** Up to two free names built on a taken one, checked against the server like the name itself. */
function useNameIdeas(taken: string | null, wpm: number): string[] {
  const [ideas, setIdeas] = useState<{ base: string; names: string[] } | null>(null);
  useEffect(() => {
    if (!taken) return;
    let live = true;
    const names = [...new Set(['frog', String(wpm)].map((s) => taken.slice(0, 20 - s.length) + s))].filter((n) => n !== taken && !usernameProblem(n));
    void Promise.all(names.map(checkUsername)).then((res) => {
      if (live) setIdeas({ base: taken, names: names.filter((_, i) => res[i] === 'available') });
    });
    return () => {
      live = false;
    };
  }, [taken, wpm]);
  return taken && ideas?.base === taken ? ideas.names : [];
}

const kbd = 'rounded bg-[#323840] px-[7px] py-0.5 text-[#c9d0d8]';

export default function GuestSpotlight({ result: r }: { result: TestResult }) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [theme] = useState(() => spotlightTheme());
  const p = PALETTES[theme];
  const firstTest = useProgress().totals.tests <= 1;
  const [name, setName] = useState('');
  const status = useUsernameStatus(name);
  const problem = name ? usernameProblem(name) : null;
  const taken = status === 'taken';
  const ideas = useNameIdeas(taken ? name : null, Math.round(r.wpm));
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const dialog = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const from = useLocation().pathname;
  const ids = useId();

  // Opens once per result, after a beat, with the board placement if it arrives in time.
  useEffect(() => {
    if (invited.has(r.id)) return;
    let live = true;
    const wait = (ms: number) => new Promise<null>((done) => window.setTimeout(() => done(null), ms));
    const board = onRankedBoard(r) && r.accuracy >= RANKED_ACCURACY
      ? Promise.race([getLeaderboard('global', r.mode as 'time' | 'words', r.mode2).then((rows) => placeOnBoard(rows, r.wpm, BOARD_SIZE)), wait(BOARD_TIMEOUT_MS)]).catch(() => null)
      : null;
    void Promise.all([board, wait(OPEN_DELAY_MS)]).then(([place]) => {
      if (!live || invited.has(r.id)) return;
      invited.add(r.id);
      setPlacement(place);
      setOpen(true);
    });
    return () => {
      live = false;
    };
  }, [r]);

  // While open: focus moves in, the page behind stops scrolling, Escape closes, and focus goes back where it was.
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
      back?.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  const claim = () => {
    if (leavingRef.current) return;
    if (problem || taken) return input.current?.focus();
    leavingRef.current = true;
    setLeaving(true);
    // the existing sign-up form takes it from here (AuthPage reads the name back out of the router state)
    navigate('/signup', { state: { from, username: name || undefined } });
  };

  // Tab stays inside the card; Enter on the card itself claims, as its hint says.
  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) {
      e.preventDefault();
      claim();
      return;
    }
    if (e.key !== 'Tab' || !dialog.current) return;
    const stops = [...dialog.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled)')];
    const at = document.activeElement;
    if (e.shiftKey ? at === stops[0] || at === dialog.current : at === stops[stops.length - 1]) {
      e.preventDefault();
      (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
    }
  };

  const board = modeLabel(r);
  const ok = status === 'available';
  const border = taken || problem ? '#e5525e' : ok ? p.accent : 'rgba(255,255,255,0.08)';
  const hint = placement
    ? `Guest results aren't ranked. Sign up and race ${board} again to take pad #${placement.rank}.`
    : 'Sign up to keep your progress in an account and race on the leaderboards.';

  return createPortal(
    <div className="fixed inset-0 z-50 animate-fade-in overflow-y-auto bg-[rgba(14,17,20,0.7)]">
      <div
        className="flex min-h-full items-center justify-center p-4 sm:p-6"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <section
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label="Claim your lily pad"
          aria-describedby={`${ids}h`}
          tabIndex={-1}
          data-spotlight={theme}
          onKeyDown={onKeyDown}
          className="relative flex w-full max-w-[520px] flex-col items-center gap-3.5 overflow-hidden rounded-2xl border p-6 text-center text-[#eef0f0] shadow-[0_24px_64px_rgba(0,0,0,0.45)] sm:p-8"
          style={{ background: p.card, borderColor: p.border, outline: 'none' }}
        >
          {p.fireflies &&
            FIREFLIES.map(([x, y], i) => (
              <span
                key={i}
                aria-hidden="true"
                className="spot-firefly pointer-events-none absolute size-1 rounded-full bg-[#ffe58a] shadow-[0_0_8px_3px_rgba(255,229,138,0.45)]"
                style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * -0.7}s` }}
              />
            ))}
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-lg text-[#858e93] transition-colors hover:text-[#eef0f0] sm:top-4 sm:right-4"
          >
            <X size={18} aria-hidden="true" />
          </button>

          <p className="text-xs tracking-[3px] uppercase" style={{ color: p.eyebrow }}>
            {firstTest ? 'first test complete' : 'test complete'}
          </p>
          <div className="ach-pop mt-2.5">
            <div className="relative size-32 sm:size-40">
              <span aria-hidden="true" className="absolute -inset-3 rounded-full border-2" style={{ borderColor: p.ring }} />
              <span aria-hidden="true" className="absolute -inset-7 rounded-full border-2 border-white/5" />
              <PadArt p={p} big />
              <span aria-hidden="true" className="absolute bottom-[30%] left-1/2 w-[52%] -translate-x-1/2 drop-shadow-[0_5px_6px_rgba(0,0,0,0.45)]">
                <Frog />
              </span>
            </div>
          </div>
          <h2 className="mt-2.5 text-xl font-semibold tabular-nums sm:text-[22px]" data-testid="spotlight-stats">
            {placement && (
              <>
                <span className="sr-only">would rank </span>
                <span style={{ color: p.accent }}>#{placement.rank}</span> ·{' '}
              </>
            )}
            {Math.round(r.wpm)} wpm · {Math.floor(r.accuracy)}%
          </h2>
          {placement && (placement.above || placement.below) && (
            <ol className="flex w-full flex-col gap-1.5" aria-label={`Nearby on the ${board} leaderboard`}>
              {placement.above && <Neighbour row={placement.above} rank={placement.rank - 1} up p={p} />}
              {placement.below && <Neighbour row={placement.below} rank={placement.rank + 1} p={p} />}
            </ol>
          )}

          <form
            noValidate
            className="flex w-full flex-col gap-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              claim();
            }}
          >
            <div className="flex w-full flex-col gap-2 text-left">
              <label htmlFor={`${ids}n`} className="text-[13px] text-[#a3abb0]">
                Name your frog
              </label>
              <div
                className="flex h-12 items-center gap-2 rounded-lg border bg-[#323840] px-3.5 focus-within:ring-1 focus-within:ring-[color:var(--spot-ring)]"
                style={{ borderColor: border, '--spot-ring': taken || problem ? '#e5525e' : p.accent } as CSSProperties}
              >
                <span className="text-[#858e93]" aria-hidden="true">
                  @
                </span>
                <input
                  ref={input}
                  id={`${ids}n`}
                  name="username"
                  value={name}
                  onChange={(e) => setName(e.target.value.trim())}
                  maxLength={20}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder="yourname"
                  aria-invalid={Boolean(problem) || taken}
                  aria-describedby={`${ids}h`}
                  className="min-w-0 flex-1 bg-transparent text-[15px] text-[#eef0f0] placeholder:text-[#6b747b]"
                  style={{ outline: 'none' }}
                />
                <span aria-live="polite" className="flex shrink-0 items-center gap-1.5 text-xs">
                  {status === 'checking' && <span className="text-[#858e93]">checking…</span>}
                  {ok && (
                    <span className="flex items-center gap-1.5" style={{ color: p.accent }}>
                      <Check size={16} aria-hidden="true" />
                      available
                    </span>
                  )}
                  {taken && (
                    <span className="flex items-center gap-1.5 text-[#ff8f98]">
                      <X size={16} aria-hidden="true" />
                      taken
                    </span>
                  )}
                </span>
              </div>
              {problem && <p className="text-xs text-[#ff8f98]">{problem}</p>}
              {ideas.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#858e93]">try</span>
                  {ideas.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setName(n);
                        input.current?.focus();
                      }}
                      className="flex h-9 items-center gap-1.5 rounded-full border border-[rgba(52,211,107,0.45)] bg-[rgba(52,211,107,0.10)] px-3.5 text-[13px] text-[#34d36b] transition-colors hover:bg-[rgba(52,211,107,0.18)]"
                    >
                      @{n}
                      <Check size={14} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : (
                <p id={`${ids}h`} className="text-xs text-[#858e93]">
                  {hint}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={leaving}
              className="h-[50px] w-full rounded-lg text-[15px] font-semibold whitespace-nowrap text-[#14181c] transition hover:brightness-110 disabled:opacity-60"
              style={{ background: p.button, boxShadow: p.buttonGlow }}
            >
              {placement ? `Claim pad #${placement.rank}` : 'Claim your pad'}
            </button>
          </form>

          <div className="flex w-full flex-wrap items-center justify-between gap-x-4 text-[13px] text-[#a3abb0]">
            <span>
              Have an account?{' '}
              <Link to="/signin" state={{ from }} className="underline underline-offset-2" style={{ color: p.accent }}>
                Sign in
              </Link>
            </span>
            <button type="button" onClick={() => setOpen(false)} className="py-2 font-medium transition-colors hover:text-[#eef0f0]">
              Maybe later
            </button>
          </div>
          <p aria-hidden="true" className="hidden justify-center gap-5 text-xs text-[#858e93] pointer-fine:flex">
            <span>
              <kbd className={kbd}>enter</kbd> create account
            </span>
            <span>
              <kbd className={kbd}>esc</kbd> keep typing
            </span>
          </p>
        </section>
      </div>
    </div>,
    document.body,
  );
}
