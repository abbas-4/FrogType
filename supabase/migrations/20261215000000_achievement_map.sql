-- Achievement map: 22 new achievements (35 in all, 6 of them secret), achievement XP, and secret catalogue rows hidden
-- from clients until earned.
--   * catalogue rows carry their path (branch), rarity (tier), XP reward and whether they are secret
--   * ft_award (same signature, grants kept by create or replace) derives every achievement from server records only and
--     pays each unlocked achievement's XP once, under the ledger key 'achievement:<id>'
--   * existing unlocks and XP rows are never deleted; the backfill at the end only adds
-- Keep in sync with src/domain/achievements.ts (tests/achievement-parity.test.ts checks ids, tiers, branches and XP).

-- ================================================================ 1. catalogue
alter table public.achievements
  add column branch text,
  add column tier text not null default 'common' check (tier in ('common', 'rare', 'epic', 'legendary')),
  add column xp int not null default 0 check (xp between 0 and 500),
  add column secret boolean not null default false;

insert into public.achievements as a (id, title, branch, tier, xp, secret) values
  ('wpm-30', 'Off the Lily Pad', 'speed', 'common', 25, false),
  ('wpm-50', 'Quick Hops', 'speed', 'common', 25, false),
  ('wpm-75', 'Swift Tongue', 'speed', 'rare', 75, false),
  ('wpm-100', 'Triple Digits', 'speed', 'epic', 150, false),
  ('wpm-125', 'Faster Than a Fly', 'speed', 'legendary', 300, false),
  ('perfect', 'Spotless', 'precision', 'common', 25, false),
  ('steady-80', 'Metronome', 'precision', 'rare', 75, false),
  ('sharpshooter', 'Sharpshooter', 'precision', 'epic', 150, false),
  ('first-test', 'First Hop', 'milestones', 'common', 25, false),
  ('tests-10', 'Finding Your Feet', 'milestones', 'common', 25, false),
  ('tests-100', 'Centurion', 'milestones', 'rare', 75, false),
  ('tests-500', 'Pond Veteran', 'milestones', 'epic', 150, false),
  ('pb-first', 'New Record', 'records', 'common', 25, false),
  ('pb-10', 'Record Breaker', 'records', 'rare', 75, false),
  ('pb-leap', 'Leapfrog', 'records', 'epic', 150, false),
  ('first-lesson', 'Student', 'learning', 'common', 25, false),
  ('lesson-glowup', 'Glow Up', 'learning', 'rare', 75, false),
  ('all-lessons', 'Graduate', 'learning', 'epic', 150, false),
  ('daily-champion', 'Challenge Accepted', 'daily', 'common', 25, false),
  ('daily-7', 'Daily Regular', 'daily', 'rare', 75, false),
  ('daily-30', 'Morning Chorus', 'daily', 'epic', 150, false),
  ('streak-3', 'Habit Forming', 'streak', 'common', 25, false),
  ('streak-7', 'Week of Ribbits', 'streak', 'rare', 75, false),
  ('streak-30', 'Full Moon', 'streak', 'legendary', 300, false),
  ('marathon-120', 'Long Jump', 'endurance', 'common', 25, false),
  ('time-1h', 'Hour in the Pond', 'endurance', 'rare', 75, false),
  ('time-5h', 'Deep Water', 'endurance', 'epic', 150, false),
  ('combo-triple', 'Triple Threat', 'combo', 'epic', 150, false),
  ('combo-renaissance', 'Renaissance Frog', 'combo', 'epic', 150, false),
  ('secret-mirror', 'Mirror Pond', 'secret', 'rare', 75, true),
  ('secret-barely', 'Barely Afloat', 'secret', 'common', 25, true),
  ('secret-polyglot', 'Polyglot Frog', 'secret', 'rare', 75, true),
  ('secret-explorer', 'Pond Hopper', 'secret', 'rare', 75, true),
  ('secret-comeback', 'Back to the Pond', 'secret', 'rare', 75, true),
  ('secret-untouchable', 'Untouchable', 'secret', 'legendary', 300, true)
on conflict (id) do update set title = excluded.title, branch = excluded.branch, tier = excluded.tier, xp = excluded.xp, secret = excluded.secret;

alter table public.achievements alter column branch set not null;

-- Secrets are not listed to anyone through the API. Earned rows stay readable to their owner via user_achievements,
-- and the (security definer) progression functions read the whole catalogue as table owner.
drop policy "achievements: readable" on public.achievements;
create policy "achievements: readable unless secret" on public.achievements for select using (not secret);

-- ================================================================ 2. progression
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
    -- secrets
    union all select 'secret-mirror', true, exists (select 1 from public.typing_tests where user_id = p_user and verified and round(wpm) = floor(accuracy))
    union all select 'secret-barely', true, exists (select 1 from public.typing_tests where user_id = p_user and verified and accuracy < 51)
    union all select 'secret-polyglot', false, (select count(distinct language) from public.typing_tests where user_id = p_user and not imported) >= 3
    union all select 'secret-explorer', false, (select count(distinct mode) from public.typing_tests where user_id = p_user and not imported
        and mode in ('time', 'words', 'custom', 'zen', 'lesson', 'daily')) = 6
    union all select 'secret-comeback', true, exists (select 1 from (
        select day - lag(day) over (order by day) as gap
        from (select distinct (submitted_at at time zone 'utc')::date as day from public.typing_tests where user_id = p_user and not imported) d) g
        where gap >= 30)
    union all select 'secret-untouchable', true, exists (select 1 from (
        select perfect, row_number() over (order by submitted_at, id) - row_number() over (partition by perfect order by submitted_at, id) as grp
        from (select id, submitted_at, accuracy = 100 and (chars ->> 'correct')::int >= 50 as perfect
              from public.typing_tests where user_id = p_user and verified) t) s
        where perfect group by grp having count(*) >= 5)
  ) a where a.ok
  on conflict (user_id, achievement_id) do update set verified = excluded.verified where ua.verified is distinct from excluded.verified;

  -- Renaissance Frog: an unlock on all eight paths (verified only when every path has a verified one).
  insert into public.user_achievements as ua (user_id, achievement_id, verified)
  select p_user, 'combo-renaissance', bool_and(has_verified) from (
    select c.branch, bool_or(u.verified) as has_verified
    from public.user_achievements u join public.achievements c on c.id = u.achievement_id
    where u.user_id = p_user and c.branch not in ('combo', 'secret')
    group by c.branch) paths
  having count(*) = 8
  on conflict (user_id, achievement_id) do update set verified = excluded.verified where ua.verified is distinct from excluded.verified;

  -- Each unlocked achievement pays its catalogue XP exactly once (unique (user_id, key)).
  insert into public.xp_transactions as x (user_id, key, amount, reason, verified)
  select p_user, 'achievement:' || c.id, c.xp, 'Achievement: ' || c.title, u.verified
  from public.user_achievements u join public.achievements c on c.id = u.achievement_id
  where u.user_id = p_user and c.xp > 0
  on conflict (user_id, key) do update set amount = excluded.amount, reason = excluded.reason, verified = excluded.verified
    where (x.amount, x.reason, x.verified) is distinct from (excluded.amount, excluded.reason, excluded.verified);
end $$;

-- ================================================================ 3. backfill
-- Existing players get the new achievements their stored records already earn, plus XP for everything they unlocked.
do $$
declare u uuid;
begin
  for u in select id from public.profiles loop perform public.ft_award(u); end loop;
end $$;
