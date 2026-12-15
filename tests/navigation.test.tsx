import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '../src/components/Layout';
import AchievementsPage from '../src/pages/AchievementsPage';
import { achievements } from '../src/domain/achievements';
import { progressStore } from '../src/state/store';

const pages = [
  ['Test', '/'],
  ['Lessons', '/lessons'],
  ['Leaderboards', '/leaderboards'],
] as const;

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="*" element={<h1>page</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

describe('main navigation', () => {
  it('has an icon link with a tooltip for each of the three main pages, and marks the active one', () => {
    renderAt('/lessons');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    for (const [name, href] of pages) {
      const link = within(nav).getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveTextContent(name); // tooltip text
    }
    expect(within(nav).queryByRole('link', { name: 'Statistics' })).toBeNull(); // reached from the profile page
    expect(within(nav).queryByRole('link', { name: 'Achievements' })).toBeNull();
    expect(within(nav).getAllByRole('link')).toHaveLength(3); // Profile and Settings live in the account dropdown
    expect(within(nav).queryByRole('link', { name: 'Practice' })).toBeNull(); // split into the custom test mode and Lessons
    expect(within(nav).getByRole('link', { name: 'Lessons' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Test' })).not.toHaveAttribute('aria-current');
  });

  it('logo links home', () => {
    renderAt('/settings');
    expect(screen.getByRole('link', { name: 'FrogType home' })).toHaveAttribute('href', '/');
  });

  it('mobile menu opens, closes on Escape, and closes after navigating', async () => {
    const user = renderAt('/');
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('navigation', { name: 'Main menu' });
    expect(within(menu).getAllByRole('link')).toHaveLength(5);

    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();

    await user.click(button);
    await user.click(within(menu).getByRole('link', { name: 'Lessons' }));
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(within(menu).getByRole('link', { name: 'Lessons' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('achievement map', () => {
  const renderPage = (unlocked: Record<string, string>) => {
    progressStore.set((p) => ({ ...p, achievements: unlocked }), false);
    return render(
      <MemoryRouter>
        <AchievementsPage />
      </MemoryRouter>,
    );
  };

  it('draws every achievement as a node, and every achievement has its own icon', () => {
    const { container } = renderPage({ 'first-test': '2026-11-01T00:00:00.000Z' });
    expect(container.querySelectorAll('[id^="node-"]')).toHaveLength(achievements.length);
    const rows = container.querySelectorAll('[id^="row-"]');
    expect(rows).toHaveLength(achievements.length);
    const icons = [...rows].flatMap((r) => [...r.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon')));
    expect(new Set(icons).size).toBe(achievements.length - achievements.filter((a) => a.secret).length); // hidden secrets draw "?"

    const first = achievements.find((a) => a.id === 'first-test')!;
    expect(screen.getByRole('button', { name: new RegExp(`^${first.title}, .*unlocked$`) })).toHaveAttribute('data-state', 'unlocked');
    expect(screen.getByRole('button', { name: /^Graduate, .*locked/ })).toHaveAttribute('data-state', 'locked');
  });

  const HIDDEN = /^Undiscovered secret achievement \d+$/;

  it('keeps secrets secret until they are unlocked: no id, name, description, label or icon anywhere in the DOM', () => {
    const { container, unmount } = renderPage({});
    const secrets = achievements.filter((a) => a.secret);
    expect(screen.getAllByRole('button', { name: HIDDEN })).toHaveLength(secrets.length);
    // every attribute value and every piece of text, not just what is visible
    const all = [...container.querySelectorAll('*')].flatMap((el) => [...el.attributes].map((at) => at.value).concat(el.childNodes.length ? [...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent ?? '') : []));
    const dom = all.join('\n');
    for (const s of secrets) {
      for (const leak of [s.id, s.title, s.description, s.short]) expect(dom, `${s.id}: ${leak}`).not.toContain(leak);
    }
    const hiddenEls = container.querySelectorAll('[id^="node-secret-"], [id^="row-secret-"]');
    expect(hiddenEls).toHaveLength(secrets.length * 2);
    for (const el of hiddenEls) {
      expect(el.id).toMatch(/^(node|row)-secret-\d+$/);
      for (const s of secrets) {
        expect(el.querySelector(`[data-icon="${s.icon}"]`)).toBeNull();
        expect(el.outerHTML).not.toContain(`lucide-${s.icon}`);
      }
    }
    unmount();

    const mirror = secrets.find((a) => a.id === 'secret-mirror')!;
    const { container: after } = renderPage({ [mirror.id]: '2026-11-01T00:00:00.000Z' });
    expect(screen.getByRole('button', { name: new RegExp(`^${mirror.title}, Secret`) })).toHaveAttribute('data-state', 'unlocked');
    expect(after.querySelector(`#node-${mirror.id}`)).not.toBeNull();
    expect(screen.getAllByRole('button', { name: HIDDEN })).toHaveLength(secrets.length - 1);
  });

  it('clicking a node shows its details and progress; Escape closes them', async () => {
    const user = userEvent.setup();
    renderPage({});
    await user.click(screen.getByRole('button', { name: /^Swift Tongue,/ }));
    const details = screen.getByRole('region', { name: 'Swift Tongue' });
    expect(details).toHaveTextContent('Reach 75 WPM');
    expect(details).toHaveTextContent('Reward: +75 XP');
    expect(within(details).getByRole('progressbar')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Swift Tongue' })).toBeNull();

    await user.click(screen.getAllByRole('button', { name: HIDDEN })[0]!);
    expect(screen.getByRole('region', { name: 'Undiscovered' })).toHaveTextContent('Reward: ???');
  });

  it('can be used from the keyboard: one tab stop, arrows move between nodes, focus goes into the details and back', async () => {
    const user = userEvent.setup();
    const { container } = renderPage({});
    const nodes = () => [...container.querySelectorAll<SVGGElement>('g[id^="node-"]')];
    expect(nodes().filter((n) => n.getAttribute('tabindex') === '0')).toHaveLength(1);

    const first = nodes().find((n) => n.getAttribute('tabindex') === '0')!;
    first.focus();
    await user.keyboard('{ArrowRight}');
    const moved = document.activeElement as SVGGElement;
    expect(moved).not.toBe(first);
    expect(moved.id).toMatch(/^node-/);
    expect(nodes().filter((n) => n.getAttribute('tabindex') === '0')).toEqual([moved]); // the tab stop follows focus
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(nodes().at(-1));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(nodes()[0]);

    await user.keyboard('{ArrowDown}{Enter}');
    const opened = nodes().find((n) => n.getAttribute('aria-pressed') === 'true')!;
    const panel = document.getElementById('achievement-details')!;
    expect(panel).toHaveAttribute('role', 'region');
    expect(document.activeElement).toBe(panel);
    expect(opened).toHaveAttribute('aria-controls', panel.id);
    await user.keyboard('{Escape}');
    expect(document.getElementById('achievement-details')).toBeNull();
    expect(document.activeElement).toBe(opened);

    await user.keyboard(' ');
    await user.click(within(document.getElementById('achievement-details')!).getByRole('button', { name: 'Close details' }));
    expect(document.activeElement).toBe(opened);
    expect(container.querySelector('svg[aria-describedby]')?.getAttribute('aria-describedby')).toBe('achievement-map-help');
    expect(document.getElementById('achievement-map-help')).toHaveTextContent(/arrow/i);
  });
});

describe('profile previews', () => {
  it('show the latest achievements and all-time stats, and link to the full pages', async () => {
    const { default: ProfilePage } = await import('../src/pages/ProfilePage');
    const { makeResult } = await import('./fixtures');
    progressStore.set(
      (p) => ({
        ...p,
        achievements: { 'first-test': '2026-11-01T00:00:00.000Z', 'tests-10': '2026-11-03T00:00:00.000Z', 'first-lesson': '2026-11-02T00:00:00.000Z', 'wpm-50': '2026-11-04T00:00:00.000Z' },
        history: [makeResult({ wpm: 40, durationMs: 30000, wordsTyped: 25 }), makeResult({ wpm: 60, durationMs: 30000, wordsTyped: 30 })],
      }),
      false,
    );
    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: `See all ${achievements.length}` })).toHaveAttribute('href', '/achievements');
    expect(screen.getByText(`4 of ${achievements.length}`)).toBeInTheDocument();
    const latest = within(screen.getByRole('list', { name: 'Latest achievements' })).getAllByRole('listitem');
    expect(latest).toHaveLength(3); // preview only, newest first
    expect(latest[0]).toHaveTextContent(achievements.find((a) => a.id === 'wpm-50')!.title);

    expect(screen.getByRole('link', { name: 'All statistics' })).toHaveAttribute('href', '/stats');
    expect(screen.getByText('50.0')).toBeInTheDocument(); // avg wpm
    expect(screen.getByText('55')).toBeInTheDocument(); // words typed
    expect(screen.queryByText('Recent activity')).toBeNull();
  });
});

describe('daily challenge', () => {
  it('lives on the Lessons page and opens its player at /lessons/daily', async () => {
    const [{ default: LessonsPage }, { default: DailyChallengePage }] = await Promise.all([import('../src/pages/LessonsPage'), import('../src/pages/DailyChallengePage')]);
    render(
      <MemoryRouter initialEntries={['/lessons']}>
        <Routes>
          <Route path="/lessons" element={<LessonsPage />} />
          <Route path="/lessons/daily" element={<DailyChallengePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Daily challenge' })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /Start challenge|Try again/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Daily challenge' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All lessons' })).toHaveAttribute('href', '/lessons');
    expect(screen.getByTestId('typing-input')).toBeInTheDocument();
  });
});

describe('custom test mode', () => {
  it('picks a passage (saving it), types it, and "change text" returns to the picker', async () => {
    const { TestPage } = await import('../src/pages/TestPage');
    progressStore.set((p) => ({ ...p, customTexts: [] }), false);
    render(
      <MemoryRouter>
        <TestPage />
      </MemoryRouter>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'custom' }));
    expect(screen.queryByTestId('typing-input')).toBeNull();
    await user.type(screen.getByLabelText('Title (optional)'), 'Frogs');
    await user.type(screen.getByLabelText(/Passage/), 'green frogs jump');
    await user.click(screen.getByRole('button', { name: 'Save passage' }));
    expect(progressStore.get().customTexts.map((c) => c.title)).toEqual(['Frogs']);

    await user.click(screen.getByRole('button', { name: 'Practice this text' }));
    expect(screen.getByTestId('words')).toHaveTextContent('greenfrogsjump');

    await user.click(screen.getByRole('button', { name: 'change text' }));
    await user.click(screen.getByRole('button', { name: 'Frogs' })); // saved passage starts directly
    expect(screen.getByTestId('words')).toHaveTextContent('greenfrogsjump');
  });
});

describe('public profile achievements', () => {
  const profile = { username: 'pond', avatar: null, bio: null, created_at: '2026-11-01T00:00:00.000Z', total_xp: 900, best_wpm: 60, avg_accuracy: 95, total_tests: 40, current_streak: 0, achievements: ['first-test', 'secret-mirror', 'secret-polyglot'] };
  const show = async (mine: Record<string, string>) => {
    const { ProfileCard } = await import('../src/pages/PublicProfilePage');
    progressStore.set((p) => ({ ...p, achievements: mine }), false);
    return render(
      <MemoryRouter>
        <ProfileCard p={profile} />
      </MemoryRouter>,
    );
  };

  it('hide secrets from visitors who have not found them, and count only what is shown', async () => {
    const { container } = await show({});
    expect(container).toHaveTextContent(achievements.find((a) => a.id === 'first-test')!.title);
    for (const s of achievements.filter((a) => a.secret)) expect(container.innerHTML).not.toContain(s.title);
    expect(screen.getByText('achievements').parentElement).toHaveTextContent('1');
  });

  it('let a visitor who unlocked a secret recognise it (and only that one)', async () => {
    const { container } = await show({ 'secret-mirror': '2026-11-02T00:00:00.000Z' });
    expect(container).toHaveTextContent('Mirror Pond');
    expect(container.innerHTML).not.toContain('Polyglot Frog');
    expect(screen.getByText('achievements').parentElement).toHaveTextContent('2');
  });
});
