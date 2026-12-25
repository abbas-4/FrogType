// The after-test invitation for guests: who sees it, when, which card, and the hand-off to the real sign-up form.
import { StrictMode } from 'react';
import type { User } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import GuestSpotlight from '../src/components/GuestSpotlight';
import { placeOnBoard, spotlightTheme } from '../src/domain/leaderboard';
import AuthPage from '../src/pages/AuthPage';
import { TestPage } from '../src/pages/TestPage';
import { defaultSettings, loadProgress } from '../src/persistence/storage';
import type { LeaderboardRow } from '../src/services/social';
import { applyIdentity, authStore, hadAccountHere } from '../src/state/auth';
import { progressStore, settingsStore } from '../src/state/store';
import { makeResult } from './fixtures';

const h = vi.hoisted(() => ({
  board: [] as unknown[],
  taken: new Set<string>(),
  signUps: [] as unknown[],
}));

vi.mock('../src/services/supabase', () => {
  const client = {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      getSession: async () => ({ data: { session: null } }),
      signUp: async (args: unknown) => {
        h.signUps.push(args);
        return { data: { session: null, user: {} }, error: null };
      },
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      if (fn === 'get_leaderboard') return { data: h.board, error: null };
      if (fn === 'username_available') return { data: !h.taken.has(String(args.p_username).toLowerCase()), error: null };
      return { data: null, error: null };
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  };
  return {
    supabase: client,
    isSupabaseConfigured: true,
    requireClient: () => client,
    pinnedClient: () => client,
    errorMessage: (e: unknown) => (e instanceof Error ? e.message : String(e)),
    rememberSession: () => true,
    setRememberSession: () => {},
    chooseSessionPersistence: () => {},
    storedSessionUserId: () => null,
    landingAuth: { path: '/', hadCode: false, error: null, message: null },
  };
});

// a two-word passage, so a test is finished by typing "frog type"
vi.mock('../src/engine/words', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/engine/words')>()), generateWords: () => ['frog', 'type'] }));

const row = (rank: number, username: string, wpm: number): LeaderboardRow => ({ rank, username, wpm, accuracy: 97, mode: 'words', mode2: 10, duration_ms: 9000, created_at: '2026-12-01T00:00:00Z' });
const alice = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email: 'alice@frog.test' } as User;
const OPEN = { timeout: 4000 };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('spotlightTheme', () => {
  it.each([
    [0, 'night'],
    [5, 'night'],
    [6, 'day'],
    [12, 'day'],
    [16, 'day'],
    [17, 'golden'],
    [19, 'golden'],
    [20, 'night'],
    [23, 'night'],
  ])('%i:30 local time is %s', (hour, theme) => {
    expect(spotlightTheme(new Date(2026, 11, 19, hour, 30))).toBe(theme);
  });

  it('falls back to the day card when the clock cannot be read', () => {
    expect(spotlightTheme(new Date(Number.NaN))).toBe('day');
  });
});

describe('placeOnBoard', () => {
  const board = [row(1, 'a', 70), row(2, 'b', 60), row(3, 'c', 60), row(4, 'd', 50)];

  it('goes below every equal speed, between its neighbours', () => {
    expect(placeOnBoard(board, 60, 50)).toEqual({ rank: 4, above: board[2], below: board[3] });
  });

  it('can top the board, end it, or start an empty one', () => {
    expect(placeOnBoard(board, 80, 50)).toEqual({ rank: 1, above: undefined, below: board[0] });
    expect(placeOnBoard(board, 40, 50)).toEqual({ rank: 5, above: board[3], below: undefined });
    expect(placeOnBoard([], 40, 50)).toEqual({ rank: 1, above: undefined, below: undefined });
  });

  it('never guesses a rank below a board that was cut off', () => {
    expect(placeOnBoard(board, 40, 4)).toBeNull();
    expect(placeOnBoard(board, 55, 4)).toEqual({ rank: 4, above: board[2], below: board[3] });
  });
});

describe('after a finished test', { timeout: 30_000 }, () => {
  beforeEach(() => {
    h.board = [row(1, 'kestrel_j', 250), row(2, 'inkpaw', 2)];
    h.taken = new Set();
    h.signUps = [];
    applyIdentity(null, 'SIGNED_OUT');
    authStore.set({ ready: true, user: null, profile: null, sessionEnded: false });
    progressStore.set(loadProgress(null));
    settingsStore.set({ ...defaultSettings, defaultMode: 'words', wordCount: 10 });
    vi.stubGlobal('fetch', async () => new Response('[]')); // no extra /api/players rows
    // a human pace: an 8x clock turns the 30ms typing delay into ~240ms per key, so tests are valid
    const start = Date.now();
    vi.spyOn(performance, 'now').mockImplementation(() => (Date.now() - start) * 8);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    applyIdentity(null, 'SIGNED_OUT');
  });

  function renderApp(strict = false) {
    const tree = (
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<TestPage />} />
          <Route path="/signup" element={<AuthPage mode="signup" />} />
          <Route path="/signin" element={<AuthPage mode="signin" />} />
        </Routes>
      </MemoryRouter>
    );
    render(strict ? <StrictMode>{tree}</StrictMode> : tree);
    return userEvent.setup({ delay: 30 });
  }

  it('promises no rank to a run below the accuracy the boards require', async () => {
    const show = (accuracy: number) => render(<GuestSpotlight result={makeResult({ mode: 'words', mode2: 10, accuracy })} />, { wrapper: MemoryRouter });
    const low = show(74.9);
    expect(await screen.findByText('Claim your pad', {}, OPEN)).toBeInTheDocument();
    low.unmount();
    show(75);
    expect(await screen.findByText('Claim pad #2', {}, OPEN)).toBeInTheDocument();
  });

  async function finishTest(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByTestId('typing-input'), 'frog type');
    await screen.findByTestId('results');
  }

  it('invites a guest after the results, with their real speed, accuracy, rank and neighbours', async () => {
    const user = renderApp();
    await finishTest(user);
    expect(screen.queryByRole('dialog')).toBeNull(); // the results come first

    const dialog = await screen.findByRole('dialog', { name: 'Claim your lily pad' }, OPEN);
    const wpm = screen.getByTestId('result-wpm').textContent;
    const acc = screen.getByTestId('result-acc').textContent;
    expect(within(dialog).getByTestId('spotlight-stats')).toHaveTextContent(`#2 · ${wpm} wpm · ${acc}`);
    expect(within(dialog).getByText('first test complete')).toBeInTheDocument();
    const [above, below] = within(dialog).getAllByRole('listitem');
    expect(above).toHaveTextContent(/#1\s*kestrel_j\s*250\.0/);
    expect(below).toHaveTextContent(/#3\s*inkpaw\s*2\.0/);
    expect(within(dialog).getByRole('button', { name: 'Claim pad #2' })).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/signin');
    expect(within(dialog).getByText(/Guest results aren't ranked/)).toBeInTheDocument();
  });

  it('never invites someone who is signed in', async () => {
    applyIdentity(alice, 'SIGNED_IN');
    const user = renderApp();
    await finishTest(user);
    await pause(1500);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('never invites an account holder who signed out on this browser', async () => {
    applyIdentity(alice, 'SIGNED_IN');
    applyIdentity(null, 'SIGNED_OUT');
    expect(hadAccountHere()).toBe(true);
    const user = renderApp();
    await finishTest(user);
    await pause(1500);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('knows account holders who signed in here before the flag existed by their local progress', () => {
    expect(hadAccountHere()).toBe(false);
    localStorage.setItem(`frogtype:progress:u:${alice.id}`, '{}');
    expect(hadAccountHere()).toBe(true);
  });

  it('skips a test that did not count (too short)', async () => {
    vi.mocked(performance.now).mockImplementation(() => Date.now()); // real clock: far under the 1 s minimum
    const user = renderApp();
    await finishTest(user);
    await pause(1500);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens once per finished test, and again after the next one, even under StrictMode', async () => {
    const user = renderApp(true);
    await finishTest(user);
    await screen.findByRole('dialog', {}, OPEN);
    await pause(1200); // double effects and re-renders have had their chance
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Maybe later' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await pause(1200);
    expect(screen.queryByRole('dialog')).toBeNull(); // dismissed stays dismissed for this test

    await user.click(screen.getByRole('button', { name: 'Restart test' }));
    await finishTest(user);
    expect(await screen.findByRole('dialog', {}, OPEN)).toHaveTextContent('test complete');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.queryByText('first test complete')).toBeNull();
  });

  it('closes with Escape and the close button, handing focus back to the results', async () => {
    const user = renderApp();
    await finishTest(user);
    await screen.findByRole('dialog', {}, OPEN);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('group', { name: 'Result actions' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Restart test' }));
    await finishTest(user);
    const dialog = await screen.findByRole('dialog', {}, OPEN);
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('checks the name with the server, then the real sign-up form creates the account with it', async () => {
    h.taken = new Set(['speedy']);
    const user = renderApp();
    await finishTest(user);
    const dialog = await screen.findByRole('dialog', {}, OPEN);
    const name = within(dialog).getByLabelText('Name your frog');

    await user.type(name, 'speedy');
    expect(await within(dialog).findByText('taken')).toBeInTheDocument();
    const idea = await within(dialog).findByRole('button', { name: '@speedyfrog' });
    await user.click(within(dialog).getByRole('button', { name: 'Claim pad #2' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument(); // a taken name can't be claimed
    expect(name).toHaveFocus();

    await user.click(idea);
    expect(name).toHaveValue('speedyfrog');
    expect(await within(dialog).findByText('available')).toBeInTheDocument();
    await user.dblClick(within(dialog).getByRole('button', { name: 'Claim pad #2' }));

    expect(await screen.findByRole('form', { name: 'Create account' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveValue('speedyfrog');
    await user.type(screen.getByLabelText('Email'), 'frog@example.test');
    await user.type(screen.getByLabelText('Password'), 'Lilypad123');
    await user.type(screen.getByLabelText('Confirm password'), 'Lilypad123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByTestId('signup-sent')).toBeInTheDocument();
    expect(h.signUps).toEqual([expect.objectContaining({ email: 'frog@example.test', options: expect.objectContaining({ data: { username: 'speedyfrog' } }) })]);
  });
});

describe('the card for the time of day', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    [9, 'day'],
    [18, 'golden'],
    [22, 'night'],
  ])('at %i:30 shows the %s design', async (hour, theme) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 19, hour, 30));
    render(
      <MemoryRouter>
        <GuestSpotlight result={makeResult({ mode: 'custom', wpm: 41.6, accuracy: 93.4 })} />
      </MemoryRouter>,
    );
    const dialog = await screen.findByRole('dialog', {}, OPEN);
    expect(dialog).toHaveAttribute('data-spotlight', theme);
    // not a ranked board: no rank is shown, only the result itself
    expect(within(dialog).getByTestId('spotlight-stats')).toHaveTextContent(/^42 wpm · 93%$/);
    expect(within(dialog).queryByRole('listitem')).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Claim your pad' })).toBeInTheDocument();
  });
});
