import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { Button, Notice, PageTitle } from '../components/ui';
import { useAuth } from '../state/auth';
import { getLeaderboard, listFriends, removeFriend, respondFriendRequest, sendFriendRequest, type Friend, type LeaderboardRow } from '../services/social';
import { errorMessage, isSupabaseConfigured } from '../services/supabase';

const BOARDS = [
  { value: 'time-15', label: 'time 15' },
  { value: 'time-30', label: 'time 30' },
  { value: 'time-60', label: 'time 60' },
  { value: 'time-120', label: 'time 120' },
  { value: 'words-10', label: 'words 10' },
  { value: 'words-25', label: 'words 25' },
  { value: 'words-50', label: 'words 50' },
  { value: 'words-100', label: 'words 100' },
] as const;
type Board = (typeof BOARDS)[number]['value'];

/** Column header and the breakpoint it shows from: mode and duration repeat the selected board, so they go first on small screens. */
const COLUMNS = [['#', 'w-12'], ['user', ''], ['wpm', ''], ['accuracy', ''], ['mode', 'hidden md:table-cell'], ['duration', 'hidden md:table-cell'], ['date', 'hidden sm:table-cell']] as const;
const RANK_COLOR: Record<number, string> = { 1: 'bg-gold/15 text-gold', 2: 'bg-silver/15 text-silver', 3: 'bg-bronze/15 text-bronze' };

/** Underlined filter tabs; radios so the selected board reads as a choice to screen readers (and to the e2e tests). */
function Tabs<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`relative px-3 py-3 text-sm whitespace-nowrap transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors ${
            o.value === value ? 'text-brand after:bg-brand' : 'text-sub after:bg-transparent hover:text-text'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function LeaderboardsPage() {
  const auth = useAuth();
  const [scope, setScope] = useState<'global' | 'friends'>('global');
  const [board, setBoard] = useState<Board>('time-60');
  const [friendsChanged, setFriendsChanged] = useState(0); // the friends board depends on who is a friend
  const queryKey = `${scope}:${board}:${auth.user?.id ?? ''}:${scope === 'friends' ? friendsChanged : ''}`;
  const [data, setData] = useState<{ key: string; rows: LeaderboardRow[] | null; err: string | null }>({ key: '', rows: null, err: null });
  const loaded = data.key === queryKey;
  const rows = loaded ? data.rows : null;
  const err = loaded ? data.err : null;

  useEffect(() => {
    if (!isSupabaseConfigured || (scope === 'friends' && !auth.user)) return;
    const [mode, mode2] = board.split('-') as ['time' | 'words', string];
    let cancelled = false;
    getLeaderboard(scope, mode, Number(mode2)).then(
      (r) => !cancelled && setData({ key: queryKey, rows: r, err: null }),
      (e) => !cancelled && setData({ key: queryKey, rows: null, err: errorMessage(e) }),
    );
    return () => {
      cancelled = true;
    };
  }, [scope, board, auth.user, queryKey]);

  return (
    <div>
      <PageTitle>Leaderboards</PageTitle>
      {!isSupabaseConfigured ? (
        <Notice>
          Leaderboards need online features. This installation has no Supabase project configured, so no rankings are shown (and none are faked). See the README to
          enable them.
        </Notice>
      ) : (
        <>
          <div className="mb-6 flex items-center overflow-x-auto shadow-[inset_0_-1px_0_var(--ft-surface-2)] [scrollbar-width:none]">
            <Tabs label="Leaderboard scope" value={scope} onChange={setScope} options={[{ value: 'global', label: 'Global' }, { value: 'friends', label: 'Friends' }]} />
            <span aria-hidden="true" className="mx-3 h-4 w-px shrink-0 bg-surface-2" />
            <Tabs label="Test mode" value={board} onChange={setBoard} options={BOARDS} />
          </div>
          {scope === 'friends' && !auth.user ? (
            <Notice>
              <Link to="/profile" className="text-brand underline">Sign in</Link> to compare results with friends.
            </Notice>
          ) : (
            <section className="overflow-hidden rounded-xl border border-surface-2/60 bg-surface">
              {err ? (
                <div className="p-5"><Notice tone="warn">{err}</Notice></div>
              ) : rows === null ? (
                <p className="px-6 py-10 text-center text-sm text-sub">Loading…</p>
              ) : rows.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-sub">No results yet for this board{scope === 'friends' ? ' among you and your friends' : ''}.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm tabular-nums">
                    <thead className="text-xs uppercase tracking-wider text-sub">
                      <tr className="border-b border-surface-2/60">
                        {COLUMNS.map(([h, cls]) => (
                          <th key={h} scope="col" className={`px-4 py-3.5 font-medium first:pl-[1.5rem] last:pr-5 sm:first:pl-[1.75rem] sm:last:pr-6 ${cls}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => {
                        const me = r.username === auth.profile?.username;
                        return (
                          <tr
                            key={`${r.rank}-${r.username}`}
                            aria-current={me ? 'true' : undefined}
                            className={`border-b border-surface-2/40 transition-colors last:border-0 ${me ? 'bg-brand/[0.07] hover:bg-brand/10' : 'hover:bg-surface-2/30'}`}
                          >
                            <td className="w-12 py-4 pr-4 pl-4 sm:pl-5">
                              <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${RANK_COLOR[r.rank] ?? 'text-sub'}`}>{r.rank}</span>
                            </td>
                            <td className="px-4 py-4">
                              <Link to={`/u/${r.username}`} className={`font-medium transition-colors hover:underline underline-offset-4 ${me ? 'text-brand' : 'text-text hover:text-brand'}`}>
                                {r.username}
                              </Link>
                              {me && <span className="ml-2 rounded bg-brand/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-brand">you</span>}
                            </td>
                            <td className={`px-4 py-4 text-base font-semibold ${me ? 'text-brand' : 'text-text'}`}>{Number(r.wpm).toFixed(1)}</td>
                            <td className={`px-4 py-4 ${me ? 'text-brand' : 'text-text'}`}>{Number(r.accuracy).toFixed(1)}%</td>
                            <td className="hidden px-4 py-4 text-sub md:table-cell">{r.mode} {r.mode2}</td>
                            <td className="hidden px-4 py-4 text-sub md:table-cell">{(r.duration_ms / 1000).toFixed(1)}s</td>
                            <td className="hidden py-4 pr-5 pl-4 text-sub sm:table-cell sm:pr-6">{new Date(r.created_at).toLocaleDateString()}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          {auth.user && <FriendsPanel onChange={() => setFriendsChanged((n) => n + 1)} />}
        </>
      )}
    </div>
  );
}

function FriendsPanel({ onChange }: { onChange: () => void }) {
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ text: string; tone: 'info' | 'warn' } | null>(null);

  const refresh = useCallback(() => listFriends().then(setFriends, (e) => setMsg({ text: errorMessage(e), tone: 'warn' })), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const act = async (fn: () => Promise<void>, ok?: string) => {
    try {
      await fn();
      if (ok) {
        setMsg({ text: ok, tone: 'info' });
        setName('');
      }
      onChange();
      await refresh();
    } catch (e) {
      setMsg({ text: errorMessage(e), tone: 'warn' });
    }
  };

  return (
    <section aria-labelledby="friends-heading" className="mt-6 rounded-xl border border-surface-2/60 bg-surface p-5 sm:p-6">
      <h2 id="friends-heading" className="mb-4 text-base font-medium text-text">Friends</h2>
      <form
        className="flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void act(() => sendFriendRequest(name), `If ${name} exists, they will see your request.`);
        }}
      >
        <label htmlFor="friend-name" className="sr-only">Friend's username</label>
        <input
          id="friend-name"
          required
          pattern="[A-Za-z0-9_]{3,20}"
          placeholder="username"
          autoComplete="off"
          spellCheck={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-surface-2 bg-bg/50 px-3 py-2 text-sm text-text placeholder:text-sub/70 transition-colors hover:border-sub/40 focus:border-brand focus:outline-none"
        />
        <Button type="submit"><UserPlus size={16} aria-hidden="true" /> Add</Button>
      </form>
      {msg && <div className="mt-3 max-w-md"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {friends === null ? null : friends.length === 0 ? (
        <p className="mt-4 text-sm text-sub">No friends yet. Add someone by username to see how you compare.</p>
      ) : (
        <ul className="-mx-2 mt-4 text-sm">
          {friends.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-surface-2/30">
              <span className="flex items-center gap-2">
                <Link to={`/u/${f.username}`} className="font-medium text-text underline-offset-4 transition-colors hover:text-brand hover:underline">{f.username}</Link>
                {f.status === 'pending' && (
                  <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-sub">{f.direction === 'incoming' ? 'wants to add you' : 'pending'}</span>
                )}
              </span>
              <span className="flex items-center gap-2">
                {f.status === 'pending' && f.direction === 'incoming' ? (
                  <>
                    <Button onClick={() => void act(() => respondFriendRequest(f.id, true))}>Accept</Button>
                    <Button variant="ghost" onClick={() => void act(() => respondFriendRequest(f.id, false))}>Decline</Button>
                  </>
                ) : (
                  <Button variant="ghost" onClick={() => void act(() => removeFriend(f.id))}>{f.status === 'pending' ? 'Cancel' : 'Remove'}</Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
