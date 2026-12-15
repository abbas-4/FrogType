-- Achievement map, part 2: the rules, the public profile's secret filter, account-wide practice totals and a batched,
-- resumable catch-up for existing players (see docs/achievement-catchup.md). Nothing here recalculates every player:
-- the catch-up only queues them, and an operator works through the queue in small batches.
-- Keep the rules in sync with src/domain/achievements.ts (tests-integration/achievements.test.ts runs both on the
-- same tests and compares the results).

-- ================================================================ 1. progression
-- FT-02: progression derived only from server records. Idempotent; safe to call any time.
-- verified = derived from server-replayed (challenge) tests or the server clock. Plain tests earn achievements only once
-- replayed. Rewards that rest on client-generated passages (lessons, dailies, other languages and modes, which are never
-- replayed) or client-reported metrics (consistency) are stored unverified, so they sync but never show publicly.
create or replace function public.ft_award(p_user uuid, p_test uuid default null) returns void
language plpgsql set search_path = '' as $$
declare
  v_longest int;
  v_tests int;
  v_ms bigint;
  v_daily int;
  v_lessons int;
  v_prs int;
  v_comeback boolean;
  v_comeback_verified boolean;
begin
  -- XP for every live (non-imported) test, recomputed from stored fields (port of xpForTest).
  insert into public.xp_transactions as x (user_id, key, amount, reason, verified)
  select p_user, 'test:' || t.id,
    least(300, round(5 + ((t.chars ->> 'correct')::int / 5.0) * greatest(0, (t.accuracy - 50) / 50.0)))::int, 'Completed test', t.verified
  from public.typing_tests t where t.user_id = p_user and not t.imported and (p_test is null or t.id = p_test) -- submit: only the new test
  on conflict (user_id, key) do update set amount = excluded.amount, reason = excluded.reason, verified = excluded.verified
    where (x.amount, x.reason, x.verified) is distinct from (excluded.amount, excluded.reason, excluded.verified);

  -- Personal bests among verified tests.
  insert into public.xp_transactions as x (user_id, key, amount, reason, verified)
  select p_user, 'pr:' || id, 25, 'New personal best', true from (
    select id, wpm, max(wpm) over (partition by mode, mode2 order by submitted_at, id rows between unbounded preceding and 1 preceding) as prev
    from public.typing_tests where user_id = p_user and verified and mode in ('time', 'words')) s
  where prev > 0 and wpm >= prev + 1 -- at least 1 WPM better: no farming in 0.01 steps
  on conflict (user_id, key) do update set amount = 25, verified = true where (x.amount, x.verified) is distinct from (25, true);

  -- Lessons passed by a live submission meeting the server's targets.
  insert into public.xp_transactions as x (user_id, key, amount, reason, verified)
  select distinct p_user, 'lesson:' || l.id, 50, 'Passed lesson: ' || l.title, false
  from public.typing_tests t join public.lessons l on l.id = t.lesson_id
  where t.user_id = p_user and not t.imported and t.wpm >= l.target_wpm and t.accuracy >= l.target_accuracy
  on conflict (user_id, key) do update set amount = 50, verified = false where (x.amount, x.verified) is distinct from (50, false);

  -- Daily challenges completed (decided by submit_test with server targets and freshness checks).
  insert into public.xp_transactions as x (user_id, key, amount, reason, verified)
  select p_user, 'daily:' || challenge_date, 100, 'Daily challenge ' || challenge_date, false
  from public.challenge_submissions where user_id = p_user and completed
  on conflict (user_id, key) do update set amount = 100, verified = false where (x.amount, x.verified) is distinct from (100, false);

  -- Streaks from server-clock days with a verified test (submitted_at cannot be backdated, unlike created_at).
  with d as (select distinct (submitted_at at time zone 'utc')::date as day from public.typing_tests where user_id = p_user and verified),
       g as (select day, day - (row_number() over (order by day))::int as grp from d),
       s as (select day, row_number() over (partition by grp order by day) as pos from g)
  insert into public.xp_transactions as x (user_id, key, amount, reason, verified)
  select p_user, 'streak:' || day, 10 * least(pos, 7)::int, 'Daily streak (' || pos || ' day' || case when pos = 1 then '' else 's' end || ')', true from s
  on conflict (user_id, key) do update set amount = excluded.amount, reason = excluded.reason, verified = true
    where (x.amount, x.verified) is distinct from (excluded.amount, true);

  with d as (select distinct (submitted_at at time zone 'utc')::date as day from public.typing_tests where user_id = p_user and verified),
       g as (select day - (row_number() over (order by day))::int as grp from d)
  select coalesce(max(c), 0) into v_longest from (select count(*) as c from g group by grp) islands;

  select count(*), coalesce(sum(duration_ms), 0) into v_tests, v_ms from public.typing_tests where user_id = p_user and verified;
  select count(*) into v_daily from public.challenge_submissions where user_id = p_user and completed;
  select count(*) into v_lessons from public.xp_transactions where user_id = p_user and key like 'lesson:%';
  select count(*) into v_prs from public.xp_transactions where user_id = p_user and key like 'pr:%';

  -- Back to the Pond: 30+ days between two consecutive practice days, by when each test was typed (created_at), not
  -- when it reached the server, so a month of offline practice uploaded at once is not a month away. Every test counts
  -- as practice, imported ones too: extra days can only close a gap. Verified when both days around the gap hold a
  -- verified test (created_at is the server clock for those).
  with days as (
    select (created_at at time zone 'utc')::date as day, bool_or(verified) as v from public.typing_tests where user_id = p_user group by 1),
  gaps as (select day - lag(day) over (order by day) as gap, v and lag(v) over (order by day) as both_verified from days)
  select coalesce(bool_or(gap >= 30), false), coalesce(bool_or(gap >= 30 and both_verified), false) into v_comeback, v_comeback_verified from gaps;

  -- Achievements (port of src/domain/achievements.ts, evaluated on server records only). Rows are only ever added.
  insert into public.user_achievements as ua (user_id, achievement_id, verified)
  select p_user, a.id, a.verified from (
    -- speed
              select 'wpm-30' as id, true as verified, exists (select 1 from public.typing_tests where user_id = p_user and verified and wpm >= 30 and duration_ms >= 10000) as ok
    union all select 'wpm-50', true, exists (select 1 from public.typing_tests where user_id = p_user and verified and wpm >= 50 and duration_ms >= 10000)
    union all select 'wpm-75', true, exists (select 1 from public.typing_tests where user_id = p_user and verified and wpm >= 75 and duration_ms >= 10000)
    union all select 'wpm-100', true, exists (select 1 from public.typing_tests where user_id = p_user and verified and wpm >= 100 and duration_ms >= 10000)
    union all select 'wpm-125', true, exists (select 1 from public.typing_tests where user_id = p_user and verified and wpm >= 125 and duration_ms >= 10000)
    -- precision. Consistency is reported by the client even on replayed tests, so rules that use it need a replayed
    -- test (speed, accuracy and duration are the server's) but can never be verified themselves.
    union all select 'perfect', true, exists (select 1 from public.typing_tests where user_id = p_user and verified and accuracy = 100 and (chars ->> 'correct')::int >= 50)
    union all select 'steady-80', false, exists (select 1 from public.typing_tests where user_id = p_user and verified and consistency >= 80 and duration_ms >= 30000)
    union all select 'sharpshooter', true, (select count(*) = 20 and avg(accuracy) >= 98 from (
        select accuracy from public.typing_tests where user_id = p_user and verified order by submitted_at desc, id desc limit 20) l)
    -- milestones
    union all select 'first-test', true, v_tests >= 1
    union all select 'tests-10', true, v_tests >= 10
    union all select 'tests-100', true, v_tests >= 100
    union all select 'tests-500', true, v_tests >= 500
    -- records
    union all select 'pb-first', true, v_prs >= 1
    union all select 'pb-10', true, v_prs >= 10
    union all select 'pb-leap', true, exists (select 1 from (
        select wpm, max(wpm) over (partition by mode, mode2 order by submitted_at, id rows between unbounded preceding and 1 preceding) as prev
        from public.typing_tests where user_id = p_user and verified and mode in ('time', 'words')) s where prev > 0 and wpm >= prev + 10)
    -- learning
    union all select 'first-lesson', false, v_lessons >= 1
    union all select 'lesson-glowup', false, exists (select 1 from public.lesson_progress where user_id = p_user and first_wpm > 0 and best_wpm - first_wpm >= 15)
    union all select 'all-lessons', false, v_lessons >= (select count(*) from public.lessons)
    -- daily
    union all select 'daily-champion', false, v_daily >= 1
    union all select 'daily-7', false, v_daily >= 7
    union all select 'daily-30', false, v_daily >= 30
    -- streaks
    union all select 'streak-3', true, v_longest >= 3
    union all select 'streak-7', true, v_longest >= 7
    union all select 'streak-30', true, v_longest >= 30
    -- endurance (119 s: a timed test may end up to a second early)
    union all select 'marathon-120', true, exists (select 1 from public.typing_tests where user_id = p_user and verified and duration_ms >= 119000)
    union all select 'time-1h', true, v_ms >= 3600000
    union all select 'time-5h', true, v_ms >= 18000000
    -- combos
    union all select 'combo-triple', false, exists (select 1 from public.typing_tests where user_id = p_user and verified
        and duration_ms >= 30000 and wpm >= 60 and accuracy >= 98 and consistency >= 80)
    -- secrets. Rules that read one test need a real attempt (10 s+, 50+ correct characters): key-mashing never counts.
    union all select 'secret-mirror', true, exists (select 1 from public.typing_tests where user_id = p_user and verified
        and duration_ms >= 10000 and (chars ->> 'correct')::int >= 50 and wpm >= 20 and round(wpm) = floor(accuracy))
    union all select 'secret-barely', true, exists (select 1 from public.typing_tests where user_id = p_user and verified
        and duration_ms >= 10000 and (chars ->> 'correct')::int >= 50 and accuracy >= 50 and accuracy < 51)
    union all select 'secret-polyglot', false, (select count(distinct language) from public.typing_tests where user_id = p_user and not imported) >= 3
    union all select 'secret-explorer', false, (select count(distinct mode) from public.typing_tests where user_id = p_user and not imported
        and mode in ('time', 'words', 'custom', 'zen', 'lesson', 'daily')) = 6
    union all select 'secret-comeback', v_comeback_verified, v_comeback
    union all select 'secret-untouchable', true, exists (select 1 from (
        select perfect, row_number() over (order by submitted_at, id) - row_number() over (partition by perfect order by submitted_at, id) as grp
        from (select id, submitted_at, accuracy = 100 and (chars ->> 'correct')::int >= 50 as perfect
              from public.typing_tests where user_id = p_user and verified) t) s
        where perfect group by grp having count(*) >= 5)
  ) a where a.ok
  on conflict (user_id, achievement_id) do update set verified = excluded.verified where ua.verified is distinct from excluded.verified;

  -- Renaissance Frog: an unlock on each of the eight paths. Never verified: the learning and daily paths rest on
  -- client-generated passages and are never verified themselves, so a fully verified set cannot exist.
  insert into public.user_achievements as ua (user_id, achievement_id, verified)
  select p_user, 'combo-renaissance', false
  from public.user_achievements u join public.achievements c on c.id = u.achievement_id
  where u.user_id = p_user and c.branch not in ('combo', 'secret')
  having count(distinct c.branch) = 8
  on conflict (user_id, achievement_id) do update set verified = excluded.verified where ua.verified is distinct from excluded.verified;

  -- Each unlocked achievement pays its catalogue XP exactly once (unique (user_id, key)).
  insert into public.xp_transactions as x (user_id, key, amount, reason, verified)
  select p_user, 'achievement:' || c.id, c.xp, 'Achievement: ' || c.title, u.verified
  from public.user_achievements u join public.achievements c on c.id = u.achievement_id
  where u.user_id = p_user and c.xp > 0
  on conflict (user_id, key) do update set amount = excluded.amount, reason = excluded.reason, verified = excluded.verified
    where (x.amount, x.reason, x.verified) is distinct from (excluded.amount, excluded.reason, excluded.verified);
end $$;

-- ================================================================ 2. practice totals
-- Every test the caller has stored (all devices, imported guest history included), for cumulative goals such as
-- Deep Water. The client counts tests still waiting to upload on top, and keeps the larger of that and its own count.
create or replace function public.practice_totals() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('tests', count(*), 'ms', coalesce(sum(duration_ms), 0))
  from public.typing_tests where user_id = (select auth.uid());
$$;

-- ================================================================ 3. public profiles hide undiscovered secrets
-- Same as 20261124000000 except the achievement list: a secret is listed only to its owner and to a viewer who has
-- earned it too. Anyone else, including every anonymous visitor, never learns which secrets the player found.
create or replace function public.get_public_profile(p_username text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pr public.profiles;
  v_streak int;
  v_viewer uuid := (select auth.uid());
begin
  if p_username is null or p_username !~ '^[A-Za-z0-9_]{3,20}$' then return null; end if;
  select * into pr from public.profiles where lower(username) = lower(p_username);
  if pr.id is null or (not pr.is_public and pr.id is distinct from v_viewer) then return null; end if;
  with d as (select distinct (submitted_at at time zone 'utc')::date as day from public.typing_tests where user_id = pr.id and verified),
       g as (select day, day - (row_number() over (order by day))::int as grp from d),
       islands as (select max(day) as last_day, count(*) as len from g group by grp)
  select coalesce((select len from islands where last_day >= (now() at time zone 'utc')::date - 1 order by last_day desc limit 1), 0)
  into v_streak;
  -- Public numbers come from server-verified records only; unverified XP is reported separately.
  return jsonb_build_object(
    'username', pr.username,
    'avatar', pr.avatar,
    'bio', pr.bio,
    'created_at', pr.created_at,
    'total_xp', coalesce((select sum(amount) from public.xp_transactions where user_id = pr.id and verified), 0),
    'unverified_xp', coalesce((select sum(amount) from public.xp_transactions where user_id = pr.id and not verified), 0),
    'best_wpm', coalesce((select max(wpm) from public.typing_tests where user_id = pr.id and verified), 0),
    'avg_accuracy', coalesce((select round(avg(accuracy), 2) from public.typing_tests where user_id = pr.id and verified), 0),
    'total_tests', (select count(*) from public.typing_tests where user_id = pr.id and not imported),
    'verified_tests', (select count(*) from public.typing_tests where user_id = pr.id and verified),
    'achievements', coalesce((
      select jsonb_agg(u.achievement_id order by u.achievement_id)
      from public.user_achievements u join public.achievements c on c.id = u.achievement_id
      where u.user_id = pr.id and u.verified
        and (not c.secret or pr.id = v_viewer
             or exists (select 1 from public.user_achievements mine where mine.user_id = v_viewer and mine.achievement_id = u.achievement_id))), '[]'),
    'current_streak', v_streak
  );
end $$;

-- ================================================================ 4. catch-up for existing players
-- Existing players earn the new achievements (and the XP of everything already unlocked) on their next sync. The
-- queue reaches players who never come back, a small batch per call; ft_award is idempotent, so any user can be
-- processed again safely. Status per user lets an interrupted run resume and failures be inspected and retried.
create table public.achievement_catchup (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  attempts int not null default 0,
  last_error text,
  queued_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table public.achievement_catchup enable row level security; -- no policies: operators only
create index achievement_catchup_open on public.achievement_catchup (status) where status <> 'done';

insert into public.achievement_catchup (user_id) select id from public.profiles on conflict do nothing;

-- Processes up to p_batch queued players (failed ones too when p_retry_failed), each in its own subtransaction: one
-- player's failure is recorded and never undoes another's work. Concurrent runners skip each other's rows.
create or replace function public.ft_achievement_catchup(p_batch int default 100, p_retry_failed boolean default false)
returns table (processed int, failed int, remaining int)
language plpgsql set search_path = '' as $$
declare
  r record;
  v_done int := 0;
  v_failed int := 0;
begin
  if p_batch is null or p_batch not between 1 and 1000 then raise exception 'batch size must be between 1 and 1000'; end if;
  for r in select q.user_id from public.achievement_catchup q
           where q.status = 'pending' or (p_retry_failed and q.status = 'failed')
           order by q.user_id limit p_batch for update skip locked
  loop
    begin
      perform public.ft_award(r.user_id);
      update public.achievement_catchup set status = 'done', attempts = attempts + 1, last_error = null, finished_at = now()
        where user_id = r.user_id;
      v_done := v_done + 1;
    exception when others then
      update public.achievement_catchup set status = 'failed', attempts = attempts + 1, last_error = left(sqlerrm, 500), finished_at = now()
        where user_id = r.user_id;
      v_failed := v_failed + 1;
    end;
  end loop;
  return query select v_done, v_failed, (select count(*)::int from public.achievement_catchup where status = 'pending');
end $$;

create or replace function public.ft_achievement_catchup_status() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'pending', count(*) filter (where status = 'pending'),
    'done', count(*) filter (where status = 'done'),
    'failed', count(*) filter (where status = 'failed'),
    'failures', coalesce((select jsonb_agg(jsonb_build_object('user_id', f.user_id, 'attempts', f.attempts, 'error', f.last_error, 'at', f.finished_at) order by f.finished_at)
                          from (select * from public.achievement_catchup where status = 'failed' order by finished_at limit 50) f), '[]'))
  from public.achievement_catchup;
$$;

-- ================================================================ 5. grants
revoke execute on function public.practice_totals() from public, anon, authenticated;
grant execute on function public.practice_totals() to authenticated;
revoke execute on function public.ft_achievement_catchup(int, boolean) from public, anon, authenticated;
revoke execute on function public.ft_achievement_catchup_status() from public, anon, authenticated;
revoke all on table public.achievement_catchup from anon, authenticated;
