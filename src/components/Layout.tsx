import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookOpen, Heart, Info, Keyboard, LogOut, Medal, Menu, Settings as SettingsIcon, User, X } from 'lucide-react';
import { Logo } from './Logo';
import { Avatar } from './Avatar';
import { AccountMenu } from './AccountMenu';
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
import { PadBadge } from './LilyPad';
import { BRANCH_COLOR } from './achievementStyle';

const nav = [
  { to: '/', label: 'Test', icon: Keyboard, end: true },
  { to: '/lessons', label: 'Lessons', icon: BookOpen },
  { to: '/leaderboards', label: 'Leaderboards', icon: Medal },
];
// Desktop reaches these from the account dropdown; mobile has no dropdown, so its menu keeps them.
const mobileNav = [...nav, { to: '/profile', label: 'Profile', icon: User, end: false }, { to: '/settings', label: 'Settings', icon: SettingsIcon, end: false }];

export function Layout() {
  const settings = useSettings();
  const progress = useProgress();
  const toasts = useToasts();
  const auth = useAuth();
  const sync = useSync();
  const location = useLocation();
  const level = levelFromXp(totalXp(progress.xp));
  const levelLabel = `Level ${level.level}, ${level.into} of ${level.needed} XP to next level`;
  const [migrating, setMigrating] = useState(false);
  const [tipsHidden, setTipsHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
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
      {/* Desktop: equal side columns keep the nav at the true center whatever the logo and account widths. */}
      <header className="relative flex items-center justify-between gap-4 py-6 md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <NavLink to="/" aria-label="FrogType home" className="shrink-0 justify-self-start rounded-lg">
          <Logo />
        </NavLink>
        <nav aria-label="Main" className="focus-hide hidden md:block" onKeyDown={(e) => e.key === 'Escape' && setTipsHidden(true)} onFocus={() => setTipsHidden(false)}>
          <ul className="flex items-center gap-1">
            {nav.map(({ to, label, icon: Icon, end }) => (
              <li key={to} onMouseEnter={() => setTipsHidden(false)}>
                <NavLink
                  to={to}
                  end={end}
                  aria-label={label}
                  className={({ isActive }) =>
                    `group relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors ${isActive ? 'text-brand' : 'text-sub hover:text-text'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon size={20} aria-hidden="true" />
                      {isActive && <span className="absolute bottom-0.5 h-0.5 w-4 rounded-full bg-brand" aria-hidden="true" />}
                      {/* Visual tooltip only; the link's accessible name is aria-label. Escape hides it (WCAG 1.4.13). */}
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-full left-1/2 z-50 mt-2 -translate-x-1/2 rounded-md bg-surface px-2 py-1 text-xs whitespace-nowrap text-text opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-hover:delay-200 group-focus-visible:opacity-100 ${tipsHidden ? 'hidden' : ''}`}
                      >
                        {label}
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="hidden shrink-0 items-center gap-3 justify-self-end md:flex">
          <NavLink to="/achievements" className="flex items-center rounded-lg text-sm text-sub hover:text-text" aria-label={levelLabel}>
            <LevelMeter level={level.level} progress={level.progress} />
          </NavLink>
          <AccountMenu />
        </div>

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
            isSupabaseConfigured &&
            auth.ready && (
              <div className="flex gap-2 p-1">
                <NavLink to="/signin" state={{ from: location.pathname }} onClick={() => setMenuOpen(false)} className="flex-1 rounded-lg bg-surface-2 px-3 py-2 text-center text-sm text-text">
                  Sign in
                </NavLink>
                <NavLink to="/signup" onClick={() => setMenuOpen(false)} className="flex-1 rounded-lg bg-brand px-3 py-2 text-center text-sm font-medium text-bg">
                  Create account
                </NavLink>
              </div>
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
                    <Icon size={20} aria-hidden="true" />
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
              <LogOut size={20} aria-hidden="true" /> Sign out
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
            unverified and never count toward leaderboards, XP or public achievements. Nothing is uploaded unless you choose to.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={migrating}
              onClick={async () => {
                setMigrating(true);
                await acceptMigration();
                setMigrating(false);
              }}
              className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-bg hover:bg-brand-hover disabled:opacity-50"
            >
              {migrating ? 'Importing…' : 'Import to my account'}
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
      <main id="main" key={location.pathname} className="flex-1 animate-fade-in pb-12 has-[>[data-fill]]:flex has-[>[data-fill]]:flex-col">
        <Outlet />
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-surface py-4 text-xs text-sub">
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
          </ul>
        </nav>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <span>FrogType — Type faster. Get better.</span>
          <span>{sync.status === 'offline' ? 'offline' : auth.user ? (sync.status === 'syncing' ? 'syncing…' : 'synced') : 'local progress'}</span>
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

const footerLink = (active: boolean) => `group flex items-center gap-1.5 rounded py-1 transition-colors ${active ? 'text-brand' : 'hover:text-text'}`;

function LevelMeter({ level, progress }: { level: number; progress: number }) {
  return (
    <span className="flex items-center gap-2" aria-hidden="true">
      <span className="tabular-nums">lv {level}</span>
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
        <span className="block h-full bg-brand" style={{ width: `${Math.round(progress * 100)}%` }} />
      </span>
    </span>
  );
}
