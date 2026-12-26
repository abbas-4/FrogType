import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { Heart, Info, LogOut, Menu, Settings as SettingsIcon, User, X } from 'lucide-react';
import { FrogIcon, Logo } from './Logo';
import { BarsIcon, StairsIcon } from './navIcons';
import { Avatar } from './Avatar';
import { AccountMenu, GuestActions } from './AccountMenu';
import { useProgress, useSettings } from '../state/store';
import { useToasts } from '../state/toasts';
import { dismissSessionEnded, useAuth } from '../state/auth';
import { isSupabaseConfigured } from '../services/supabase';
import { signOutWithToast } from '../services/social';
import { useSync, acceptMigration, declineMigration } from '../services/sync';
import { levelFromXp, totalXp } from '../domain/progression';
import { DONATION_URL } from '../domain/donation';
import { achievementById, xpFor as achievementXp } from '../domain/achievements';
import { refreshAchievements } from '../services/achievements';
import { LoadError } from './LoadError';
import { PadBadge } from './LilyPad';
import { BRANCH_COLOR } from './achievementStyle';

const nav = [
  { to: '/', label: 'Test', icon: FrogIcon, end: true },
  { to: '/lessons', label: 'Lessons', icon: StairsIcon },
  { to: '/leaderboards', label: 'Leaderboards', icon: BarsIcon },
];
// Desktop reaches these from the account dropdown (guests: the footer); mobile has no dropdown, so its menu keeps them.
const mobileNav = [...nav, { to: '/profile', label: 'Profile', icon: User, end: false }, { to: '/settings', label: 'Settings', icon: SettingsIcon, end: false }];

export function Layout() {
  const settings = useSettings();
  const progress = useProgress();
  const toasts = useToasts();
  const auth = useAuth();
  const sync = useSync();
  const location = useLocation();
  const onTest = location.pathname === '/'; // the test page has a borderless footer, and hides it and the header while typing
  const level = levelFromXp(totalXp(progress.xp));
  const levelLabel = `Level ${level.level}, ${level.into} of ${level.needed} XP to next level`;
  const [menuOpen, setMenuOpen] = useState(false);
  const authReady = auth.ready || !isSupabaseConfigured;
  const guest = isSupabaseConfigured && auth.ready && !auth.user;
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);

  // Mobile menu: focus the first item on open; Escape or a click outside closes it.
  useEffect(() => {
    if (!menuOpen) return;
    menuPanel.current?.querySelector('a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menuPanel.current?.contains(t) && !menuButton.current?.contains(t)) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [menuOpen]);

  // Opening another page starts at its top under its own title (Back keeps the browser's restored position; #hash pages scroll themselves).
  const navigation = useNavigationType();
  const lastPath = useRef(location.pathname);
  useLayoutEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    const heading = document.querySelector('#main h1')?.textContent;
    document.title = heading ? `${heading} – FrogType` : 'FrogType';
    if (navigation !== 'POP' && !location.hash) document.documentElement.scrollTop = 0;
  }, [location, navigation]);

  // new achievement rules may already be met by history this device holds
  useEffect(() => refreshAchievements(), []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.motion = settings.reducedMotion === 'system' ? '' : settings.reducedMotion;
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--ft-bg').trim());
  }, [settings.theme, settings.reducedMotion]);

  // 1664px = 1600px of content + sm:px-8 padding; every page shares this width.
  return (
    <div className="mx-auto flex min-h-screen max-w-[1664px] flex-col px-4 sm:px-8">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded focus:bg-brand focus:px-3 focus:py-1 focus:text-bg">
        Skip to content
      </a>
      {/* Equal side columns keep the nav at the true center; on a narrow tablet they give way before anything overlaps. */}
      <header className={`relative flex items-center justify-between gap-2 py-4 md:grid md:grid-cols-[1fr_auto_1fr] lg:gap-4 lg:px-2 font-header ${onTest ? 'focus-hide' : ''}`}>
        <NavLink to="/" aria-label="FrogType home" className="shrink-0 justify-self-start rounded-lg">
          <Logo className="h-6 min-[360px]:h-7 lg:h-9" />
        </NavLink>
        <MainNav />
        <div className="flex shrink-0 items-center gap-1 justify-self-end">
          {guest ? (
            <GuestActions />
          ) : (
            authReady && (
              <div className="hidden items-center gap-1 rounded-full bg-surface p-1 md:flex">
                <NavLink to="/achievements" className="flex h-10 items-center rounded-full px-3 text-sm text-sub transition-colors hover:text-text" aria-label={levelLabel}>
                  <LevelMeter level={level.level} progress={level.progress} />
                </NavLink>
                <AccountMenu />
              </div>
            )
          )}
          <button
            ref={menuButton}
            type="button"
            aria-label="Menu"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((o) => !o)}
            className="focus-hide flex h-10 w-10 items-center justify-center rounded-lg text-sub hover:bg-brand/5 hover:text-brand md:hidden"
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>
        <div
          ref={menuPanel}
          id="mobile-menu"
          className={`absolute inset-x-0 top-full z-40 rounded-lg border border-surface-2 bg-surface p-2 transition duration-150 md:hidden ${menuOpen ? 'visible translate-y-0 opacity-100' : 'invisible -translate-y-1 opacity-0'}`}
        >
          {auth.user ? (
            <NavLink to="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-brand/5">
              <Avatar avatar={auth.profile?.avatar} username={auth.profile?.username ?? '?'} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-text">{auth.profile?.username ?? 'Your account'}</span>
                <span className="block truncate text-xs text-sub">{auth.user.email}</span>
              </span>
            </NavLink>
          ) : (
            guest && (
              <NavLink to="/signin" state={{ from: location.pathname }} onClick={() => setMenuOpen(false)} className="m-1 block rounded-full bg-surface-2 px-3 py-2 text-center text-sm text-text sm:hidden">
                Sign in
              </NavLink>
            )
          )}
          <NavLink to="/achievements" onClick={() => setMenuOpen(false)} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm text-sub hover:bg-brand/5" aria-label={levelLabel}>
            <LevelMeter level={level.level} progress={level.progress} />
          </NavLink>
          <nav aria-label="Main menu" className="mt-1 border-t border-surface-2 pt-1">
            <ul>
              {mobileNav.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${isActive ? 'bg-brand/10 text-brand' : 'text-text hover:bg-brand/5 hover:text-brand'}`
                    }
                  >
                    <span className="flex w-6 justify-center">
                      <Icon size={20} />
                    </span>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          {auth.user && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void signOutWithToast();
              }}
              className="mt-1 flex w-full items-center gap-3 rounded-lg border-t border-surface-2 px-3 py-2.5 text-sm text-text hover:bg-brand/5 hover:text-brand"
            >
              <span className="flex w-6 justify-center">
                <LogOut size={20} aria-hidden="true" />
              </span>
              Sign out
            </button>
          )}
        </div>
      </header>

      {auth.sessionEnded && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-surface-2 bg-surface px-4 py-3 text-sm">
          <p className="text-sub">
            <span className="text-text">You've been signed out.</span> Your session expired or you signed out in another window. Your synced progress is safe; tests you
            take now are saved in this browser as a guest.
          </p>
          <div className="flex gap-2">
            {isSupabaseConfigured && (
              <NavLink to="/signin" state={{ from: location.pathname }} onClick={dismissSessionEnded} className="rounded-lg bg-brand px-3 py-1.5 font-medium text-bg hover:bg-brand-hover">
                Sign in again
              </NavLink>
            )}
            <button type="button" onClick={dismissSessionEnded} className="rounded-lg bg-surface-2 px-3 py-1.5 text-text">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {sync.migrationOffer !== null && (
        <div role="dialog" aria-labelledby="migrate-title" className="mb-4 rounded-lg border border-brand/40 bg-surface p-4">
          <h2 id="migrate-title" className="font-medium text-text">Import this browser's guest progress into your account?</h2>
          <p className="mt-1 text-sm text-sub">
            {sync.migrationOffer} test{sync.migrationOffer === 1 ? ' was' : 's were'} recorded here while signed out. Only accept if they are yours: they move into this
            account (and leave guest mode). Nothing already in your account is replaced, and tests are never uploaded twice. Imported tests stay in your history as
            unverified and never count toward leaderboards or your public profile. Nothing is uploaded unless you choose to.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => void acceptMigration()}
              className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-bg hover:bg-brand-hover"
            >
              Import to my account
            </button>
            <button type="button" onClick={() => void declineMigration()} className="rounded-lg bg-surface-2 px-3 py-1.5 text-sm text-text">
              Keep as guest data
            </button>
          </div>
        </div>
      )}
      {sync.status === 'error' && sync.message && (
        <p role="alert" className="mb-4 rounded-lg border border-error/40 px-4 py-2 text-sm text-error">
          {sync.message}
        </p>
      )}

      {/* a page whose root has data-fill can grow to the footer (the achievement map does) */}
      <LoadError path={location.pathname}>
        <Suspense fallback={<div className="flex-1" />}>
          <main id="main" key={location.pathname} className="flex-1 animate-fade-in pb-12 has-[>[data-fill]]:flex has-[>[data-fill]]:flex-col">
            <Outlet />
          </main>
        </Suspense>
      </LoadError>

      <footer className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-sub ${onTest ? 'focus-hide pt-2 pb-8 lg:px-2' : 'border-t border-surface py-4'}`}>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {DONATION_URL && (
              <li>
                <a href={DONATION_URL} target="_blank" rel="noopener noreferrer" className={footerLink(false)}>
                  <Heart size={12} aria-hidden="true" className="transition-colors group-hover:text-tongue" />
                  Support <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            )}
            <li>
              <NavLink to="/about" className={({ isActive }) => footerLink(isActive)}>
                <Info size={12} aria-hidden="true" className="transition-colors group-hover:text-brand" />
                About
              </NavLink>
            </li>
            <li>
              <NavLink to="/privacy" className={({ isActive }) => footerLink(isActive)}>
                Privacy
              </NavLink>
            </li>
            <li>
              <NavLink to="/terms" className={({ isActive }) => footerLink(isActive)}>
                Terms
              </NavLink>
            </li>
            {/* the header has no account dropdown for guests */}
            <li>
              <NavLink to="/profile" className={({ isActive }) => footerLink(isActive)}>
                <User size={12} aria-hidden="true" className="transition-colors group-hover:text-brand" />
                Profile
              </NavLink>
            </li>
            <li>
              <NavLink to="/settings" className={({ isActive }) => footerLink(isActive)}>
                <SettingsIcon size={12} aria-hidden="true" className="transition-colors group-hover:text-brand" />
                Settings
              </NavLink>
            </li>
          </ul>
        </nav>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span>FrogType — Type faster. Get better.</span>
          <span>{sync.status === 'offline' ? 'offline' : auth.user ? (sync.status === 'syncing' ? 'syncing…' : sync.message ? 'not synced yet' : 'synced') : 'local progress'}</span>
        </div>
      </footer>

      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => {
          const a = t.achievementId ? achievementById(t.achievementId) : undefined;
          if (!a)
            return (
              <div key={t.id} className="animate-fade-in max-w-[min(24rem,calc(100vw-2rem))] rounded-lg border border-brand/30 bg-surface px-4 py-3">
                <div className="text-sm font-medium text-brand">{t.title}</div>
                {t.body && <div className="text-sm text-text">{t.body}</div>}
              </div>
            );
          const color = BRANCH_COLOR[a.branch];
          return (
            <div
              key={t.id}
              data-testid="achievement-toast"
              className={`animate-fade-in flex w-80 max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg border bg-surface px-4 py-3 ${a.secret || a.tier === 'legendary' ? 'ach-glint' : ''}`}
              style={{ borderColor: color, ['--glint' as string]: color }}
            >
              <span className="ach-pop">
                <PadBadge a={a} state="unlocked" size={44} />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-medium tracking-wide uppercase" style={{ color }}>
                  {t.title}
                </span>
                <span className="block truncate font-medium text-text">{a.title}</span>
                <span className="block text-xs text-sub">
                  <span className="text-brand">+{achievementXp(a)} XP</span> · {a.secret ? 'you found a secret' : a.tier}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Desktop tabs. One bubble sits behind the active tab and slides to the next one. */
function MainNav() {
  const { pathname } = useLocation();
  const ref = useRef<HTMLElement>(null);
  const [bubble, setBubble] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    const place = () => {
      const tab = el.querySelector<HTMLElement>('[aria-current="page"]');
      setBubble(tab && { left: tab.offsetLeft, width: tab.offsetWidth });
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(place); // tab widths change with the window and when the header font loads
    ro.observe(el);
    return () => ro.disconnect();
  }, [pathname]);

  return (
    <nav ref={ref} aria-label="Main" className="focus-hide relative isolate hidden rounded-full bg-surface p-1 md:block">
      {bubble && (
        <span
          aria-hidden="true"
          data-testid="nav-bubble"
          className="absolute inset-y-1 left-0 -z-10 rounded-full bg-nav-active transition-[translate,width] duration-300 ease-out"
          style={{ translate: `${bubble.left}px`, width: bubble.width }}
        />
      )}
      <ul className="flex items-center gap-1">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors lg:gap-2 lg:px-4 xl:px-6 ${isActive ? 'text-brand' : 'text-text/65 hover:text-text'}`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const footerLink = (active: boolean) => `group flex items-center gap-1.5 rounded py-1 transition-colors ${active ? 'text-brand' : 'hover:text-text'}`;

function LevelMeter({ level, progress }: { level: number; progress: number }) {
  return (
    <span className="flex items-center gap-2" aria-hidden="true">
      <span className="whitespace-nowrap tabular-nums">lv {level}</span>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
        <span className="block h-full bg-brand" style={{ width: `${Math.round(progress * 100)}%` }} />
      </span>
    </span>
  );
}
