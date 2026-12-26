import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '../src/components/Layout';
import AchievementsPage from '../src/pages/AchievementsPage';
import { achievements } from '../src/domain/achievements';
import { textToWords } from '../src/engine/words';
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
  it('has a labelled link for each of the three main pages, and marks the active one', () => {
    renderAt('/lessons');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    for (const [name, href] of pages) {
      const link = within(nav).getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveTextContent(name); // visible label
    }
    expect(within(nav).queryByRole('link', { name: 'Statistics' })).toBeNull(); // reached from the profile page
    expect(within(nav).queryByRole('link', { name: 'Achievements' })).toBeNull();
    expect(within(nav).getAllByRole('link')).toHaveLength(3); // Profile and Settings live in the account dropdown
    expect(within(nav).queryByRole('link', { name: 'Practice' })).toBeNull(); // split into the custom test mode and Lessons
    expect(within(nav).getByRole('link', { name: 'Lessons' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Test' })).not.toHaveAttribute('aria-current');
  });

  it('opens each page at its top under its own title', async () => {
    const user = renderAt('/settings');
    document.documentElement.scrollTop = 500;
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Lessons' }));
    expect(document.documentElement.scrollTop).toBe(0);
    expect(document.title).toBe('page – FrogType');
  });

  it('a page that fails to load leaves the navigation usable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => {
      throw new Error('Failed to fetch dynamically imported module');
    };
    render(
      <MemoryRouter initialEntries={['/stats']}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="stats" element={<Broken />} />
            <Route path="*" element={<h1>page</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Lessons' }));
    expect(screen.getByRole('heading', { name: 'page' })).toBeInTheDocument();
    vi.restoreAllMocks();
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
    const start = screen.getByRole('link', { name: /Start challenge|Try again/ });
    expect(start).toHaveAttribute('href', '/lessons/daily'); // a crawlable link, not a button
    await userEvent.setup().click(start);
    expect(screen.getByRole('heading', { level: 1, name: 'Daily challenge' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'How the daily challenge works' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All lessons' })).toHaveAttribute('href', '/lessons');
    expect(screen.getByTestId('typing-input')).toBeInTheDocument();
  });

  it('keeps its challenge when midnight UTC passes mid-test', async () => {
    const { default: DailyChallengePage } = await import('../src/pages/DailyChallengePage');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2026, 11, 24, 23, 59) });
    render(<DailyChallengePage />, { wrapper: MemoryRouter });
    const words = screen.getByTestId('words').textContent;
    vi.setSystemTime(Date.UTC(2026, 11, 25, 0, 1));
    act(() => progressStore.set((p) => ({ ...p }), false)); // what saving the result does
    expect(screen.getByText(/2026-12-24/)).toBeInTheDocument();
    expect(screen.getByTestId('words').textContent).toBe(words);
    vi.useRealTimers();
  });
});

describe('custom test mode', () => {
  it('turns typographic characters into ones a keyboard types', () => {
    expect(textToWords('It’s “here” — now…\u200b')).toEqual(["It's", '"here"', '-', 'now...']);
  });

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

describe('achievement map canvas', () => {
  const renderMap = () => {
    progressStore.set((p) => ({ ...p, achievements: {} }), false);
    const r = render(
      <MemoryRouter>
        <AchievementsPage />
      </MemoryRouter>,
    );
    const svg = r.container.querySelector<SVGSVGElement>('svg[aria-label="Achievement paths branching from your frog"]')!;
    const view = () => {
      const [, x, y, k] = /translate\(([-\d.e]+) ([-\d.e]+)\) scale\(([-\d.e]+)\)/.exec(svg.querySelector(':scope > g')!.getAttribute('transform')!)!.map(Number);
      return { x: x!, y: y!, k: k! };
    };
    return { ...r, svg, view };
  };
  const near = (a: { x: number; y: number; k: number }, b: { x: number; y: number; k: number }) => {
    expect(a.x).toBeCloseTo(b.x, 3);
    expect(a.y).toBeCloseTo(b.y, 3);
    expect(a.k).toBeCloseTo(b.k, 5);
  };
  /** waits until an eased move has stopped changing the map */
  const settle = async () => {
    let before;
    do {
      before = document.body.innerHTML;
      await act(() => new Promise((res) => setTimeout(res, 100)));
    } while (document.body.innerHTML !== before);
  };
  const node = (name: RegExp) => screen.getByRole('button', { name });

  it('dragging moves the map and never opens the achievement it started on', async () => {
    const { svg, view } = renderMap();
    const start = view();
    const pad = node(/^Swift Tongue,/);
    fireEvent.pointerDown(pad, { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 300, clientY: 300 });
    fireEvent.pointerMove(svg, { pointerId: 1, pointerType: 'mouse', clientX: 302, clientY: 301 }); // a wobble is still a click
    expect(view()).toEqual(start);
    fireEvent.pointerMove(svg, { pointerId: 1, pointerType: 'mouse', clientX: 360, clientY: 260 });
    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'mouse', clientX: 360, clientY: 260 });
    fireEvent.click(pad);
    near(view(), { ...start, x: start.x + 60, y: start.y - 40 });
    expect(document.getElementById('achievement-details')).toBeNull();

    // a press that stays put is still a click
    fireEvent.pointerDown(pad, { pointerId: 2, button: 0, pointerType: 'mouse', clientX: 360, clientY: 260 });
    fireEvent.pointerUp(pad, { pointerId: 2, pointerType: 'mouse', clientX: 360, clientY: 260 });
    fireEvent.click(pad);
    expect(screen.getByRole('region', { name: 'Swift Tongue' })).toBeInTheDocument();
  });

  it('cannot be dragged out of sight', () => {
    const { svg, view } = renderMap();
    fireEvent.pointerDown(svg, { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 0, clientY: 0 });
    fireEvent.pointerMove(svg, { pointerId: 1, pointerType: 'mouse', clientX: 50_000, clientY: 50_000 });
    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'mouse' });
    const v = view();
    // the middle of the 1000 × 640 viewport is still over the map
    expect((500 - v.x) / v.k).toBeGreaterThan(-700);
    expect((320 - v.y) / v.k).toBeGreaterThan(-700);
  });

  it('zooms with the wheel about the pointer, with a pinch, and with the buttons; reset returns home', async () => {
    const { svg, view } = renderMap();
    const home = view();
    fireEvent.wheel(svg, { deltaY: -200, clientX: 700, clientY: 200 });
    await settle();
    const zoomed = view();
    expect(zoomed.k).toBeGreaterThan(home.k);
    // the world point under the pointer stayed under it
    expect((700 - zoomed.x) / zoomed.k).toBeCloseTo((700 - home.x) / home.k, 0);
    expect((200 - zoomed.y) / zoomed.k).toBeCloseTo((200 - home.y) / home.k, 0);

    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    await settle();
    near(view(), home);

    // two fingers spreading apart zoom in
    fireEvent.pointerDown(svg, { pointerId: 1, pointerType: 'touch', clientX: 400, clientY: 300 });
    fireEvent.pointerDown(svg, { pointerId: 2, pointerType: 'touch', clientX: 500, clientY: 300 });
    fireEvent.pointerMove(svg, { pointerId: 2, pointerType: 'touch', clientX: 600, clientY: 300 });
    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'touch' });
    fireEvent.pointerUp(svg, { pointerId: 2, pointerType: 'touch' });
    expect(view().k).toBeCloseTo(home.k * 2, 5);

    const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
    for (let i = 0; i < 8; i++) fireEvent.click(zoomIn);
    await settle();
    expect(view().k).toBeCloseTo(2.4, 5); // capped, and the button says so
    expect(zoomIn).toBeDisabled();
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' });
    for (let i = 0; i < 12; i++) fireEvent.click(zoomOut);
    await settle();
    expect(zoomOut).toBeDisabled();
    expect(view().k).toBeLessThan(home.k);
  });

  it('keyboard: + and - zoom, 0 resets, and moving to a node off screen brings it into view', async () => {
    const user = userEvent.setup();
    const { container, view } = renderMap();
    const home = view();
    const first = container.querySelector<SVGGElement>('g.ach-node[tabindex="0"]')!;
    first.focus();
    await user.keyboard('+');
    await settle();
    expect(view().k).toBeGreaterThan(home.k);
    await user.keyboard('0');
    await settle();
    near(view(), home);

    await user.keyboard('{End}');
    const last = document.activeElement as SVGGElement;
    await settle();
    const v = view();
    const [cx, cy] = [Number(last.querySelector('circle')!.getAttribute('cx')), Number(last.querySelector('circle')!.getAttribute('cy'))];
    const [sx, sy] = [cx * v.k + v.x, cy * v.k + v.y];
    expect(sx).toBeGreaterThan(0);
    expect(sx).toBeLessThan(1000);
    expect(sy).toBeGreaterThan(0);
    expect(sy).toBeLessThan(640);
  });
});
