// Leaderboards page with a configured-but-mocked backend: board switching, the signed-in row, podium ranks, friends panel.
import type { User } from '@supabase/supabase-js';
import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import LeaderboardsPage from '../src/pages/LeaderboardsPage';
import { authStore, type Profile } from '../src/state/auth';
import { getLeaderboard, listFriends, respondFriendRequest, sendFriendRequest, type LeaderboardRow } from '../src/services/social';

vi.mock('../src/services/supabase', async (importOriginal) => ({ ...(await importOriginal<object>()), isSupabaseConfigured: true }));
vi.mock('../src/services/social', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getLeaderboard: vi.fn(),
  listFriends: vi.fn(),
  sendFriendRequest: vi.fn(),
  respondFriendRequest: vi.fn(),
  removeFriend: vi.fn(),
}));

const row = (rank: number, username: string, wpm: number): LeaderboardRow => ({ rank, username, wpm, accuracy: 95, mode: 'time', mode2: 60, duration_ms: 60000, created_at: '2026-12-01T00:00:00Z' });
const profile = { id: 'u1', username: 'alice' } as Profile;

beforeEach(() => {
  vi.mocked(getLeaderboard).mockReset().mockResolvedValue([row(1, 'bob', 80), row(2, 'alice', 70), row(3, 'cat', 60), row(4, 'dan', 50)]);
  vi.mocked(listFriends).mockReset().mockResolvedValue([{ id: 7, username: 'eve', status: 'pending', direction: 'incoming' }]);
  vi.mocked(sendFriendRequest).mockReset().mockResolvedValue(undefined);
  vi.mocked(respondFriendRequest).mockReset().mockResolvedValue(undefined);
  authStore.set({ ready: true, user: null, profile: null });
});

const renderPage = () => {
  render(<MemoryRouter><LeaderboardsPage /></MemoryRouter>);
  return userEvent.setup();
};

it('logged out: global board loads, switching boards refetches, friends scope asks to sign in, no friends panel', async () => {
  const user = renderPage();
  expect(await screen.findByRole('link', { name: 'bob' })).toHaveAttribute('href', '/u/bob');
  expect(getLeaderboard).toHaveBeenLastCalledWith('global', 'time', 60);
  await user.click(screen.getByRole('radio', { name: 'words 25' }));
  expect(screen.getByRole('radio', { name: 'words 25' })).toHaveAttribute('aria-checked', 'true');
  await waitFor(() => expect(getLeaderboard).toHaveBeenLastCalledWith('global', 'words', 25));
  await user.click(screen.getByRole('radio', { name: 'Friends' }));
  expect(screen.getByText(/to compare results with friends/)).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Friends' })).toBeNull();
  expect(document.querySelector('tr[aria-current]')).toBeNull();
});

it('logged in: own row is marked, podium ranks are coloured, friends load and requests can be sent and answered', async () => {
  authStore.set({ user: { id: 'u1' } as User, profile });
  const user = renderPage();
  await screen.findByRole('link', { name: 'alice' });
  const mine = document.querySelector('tr[aria-current="true"]') as HTMLElement;
  expect(within(mine).getByText('you')).toBeInTheDocument();
  expect(within(mine).getByRole('link', { name: 'alice' })).toBeInTheDocument();
  expect(document.querySelectorAll('tr[aria-current]')).toHaveLength(1);
  const ranks = [...document.querySelectorAll('tbody tr td:first-child span')].map((s) => s.className);
  expect(ranks.map((c) => /text-(gold|silver|bronze|sub)/.exec(c)?.[1])).toEqual(['gold', 'silver', 'bronze', 'sub']);

  await user.click(screen.getByRole('radio', { name: 'Friends' }));
  await waitFor(() => expect(getLeaderboard).toHaveBeenLastCalledWith('friends', 'time', 60));

  expect(await screen.findByRole('link', { name: 'eve' })).toBeInTheDocument();
  expect(screen.getByText('wants to add you')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Accept' }));
  expect(respondFriendRequest).toHaveBeenCalledWith(7, true);

  await user.type(screen.getByLabelText("Friend's username"), 'frank');
  await user.click(screen.getByRole('button', { name: 'Add' }));
  expect(sendFriendRequest).toHaveBeenCalledWith('frank');
  expect(await screen.findByText('If frank exists, they will see your request.')).toBeInTheDocument();
});
