-- Frog Cursor: the optional frog caret and its secret achievement, Tongue Twister.
--   * typing_tests.frog_cursor: the test was typed with Frog Cursor on from the first key to the last. Reported by the
--     client (like consistency), so the achievement it earns is stored unverified: it syncs but never shows publicly.
--   * ft_insert_test stores it (anything but JSON true is false); ft_award gains the rule. Both are otherwise unchanged
--     (20261123000000_security_hardening.sql and 20261216000000_achievement_rules.sql).
-- Keep in sync with src/domain/achievements.ts (tests/achievements.test.ts checks the catalogue row and the rule).
-- Existing tests default to false, so nobody earns it retroactively; no catch-up is needed.

-- ================================================================ 1. the flag
-- Constant default: no table rewrite on Postgres 11+.
alter table public.typing_tests add column frog_cursor boolean not null default false;

create or replace function public.ft_insert_test(p jsonb, v_user uuid, v_ranked boolean, v_imported boolean, v_verified boolean,
  v_challenge uuid, v_flags text[], v_created timestamptz) returns boolean
language plpgsql set search_path = '' as $$
declare
  inserted int;
begin
  insert into public.typing_tests (id, user_id, created_at, mode, mode2, wpm, raw, accuracy, consistency, chars, duration_ms, words_typed,
    language, punctuation, numbers, difficulty, samples, char_stats, bigram_errors, lesson_id, daily_date, ranked, imported,
    verified, challenge_id, flags, frog_cursor)
  values ((p ->> 'id')::uuid, v_user, v_created, p ->> 'mode', (p ->> 'mode2')::int,
    (p ->> 'wpm')::numeric, (p ->> 'raw')::numeric, (p ->> 'accuracy')::numeric, least(greatest((p ->> 'consistency')::numeric, 0), 100),
    jsonb_build_object('correct', (p -> 'chars' ->> 'correct')::int, 'incorrect', (p -> 'chars' ->> 'incorrect')::int,
                       'extra', (p -> 'chars' ->> 'extra')::int, 'missed', (p -> 'chars' ->> 'missed')::int),
    (p ->> 'duration_ms')::int, (p ->> 'words_typed')::int, p ->> 'language', (p ->> 'punctuation')::boolean,
    (p ->> 'numbers')::boolean, p ->> 'difficulty', coalesce(p -> 'samples', '[]'), coalesce(p -> 'char_stats', '{}'),
    coalesce(p -> 'bigram_errors', '{}'), nullif(p ->> 'lesson_id', ''), (p ->> 'daily_date')::date, v_ranked, v_imported,
    v_verified, v_challenge, v_flags, coalesce(p -> 'frog_cursor' = 'true'::jsonb, false))
  on conflict (id) do nothing;
  get diagnostics inserted = row_count;
  return inserted = 1;
end $$;

-- ================================================================ 2. catalogue
insert into public.achievements as a (id, title, branch, tier, xp, secret) values
  ('secret-frog-cursor', 'Tongue Twister', 'secret', 'common', 25, true)
on conflict (id) do update set title = excluded.title, branch = excluded.branch, tier = excluded.tier, xp = excluded.xp, secret = excluded.secret;

-- ================================================================ 3. rules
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
    -- Tongue Twister: a real attempt typed with Frog Cursor on throughout. The flag is the client's, so never verified.
    union all select 'secret-frog-cursor', false, exists (select 1 from public.typing_tests where user_id = p_user and not imported
        and frog_cursor and duration_ms >= 10000 and (chars ->> 'correct')::int >= 50)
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
