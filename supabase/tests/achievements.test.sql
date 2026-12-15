-- pgTAP tests for 20261216000000_achievement_rules.sql: secrets need a real attempt, comebacks follow when tests were
-- typed, Renaissance can unlock, public profiles hide undiscovered secrets, practice totals, and the batched catch-up.
-- Synthetic users only. Everything runs inside one transaction and is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(39);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'owner@ach.test', '{"username":"ach_owner","public_profile":true}'),
  ('a0000000-0000-4000-8000-000000000002', 'finder@ach.test', '{"username":"ach_finder"}'),
  ('a0000000-0000-4000-8000-000000000003', 'other@ach.test', '{"username":"ach_other"}'),
  ('a0000000-0000-4000-8000-000000000004', 'masher@ach.test', '{"username":"ach_masher"}'),
  ('a0000000-0000-4000-8000-000000000005', 'offline@ach.test', '{"username":"ach_offline"}'),
  ('a0000000-0000-4000-8000-000000000006', 'away@ach.test', '{"username":"ach_away"}'),
  ('a0000000-0000-4000-8000-000000000007', 'fakeaway@ach.test', '{"username":"ach_fakeaway"}'),
  ('a0000000-0000-4000-8000-000000000008', 'renaissance@ach.test', '{"username":"ach_renaissance"}'),
  ('a0000000-0000-4000-8000-000000000009', 'old1@ach.test', '{"username":"ach_old1"}'),
  ('a0000000-0000-4000-8000-00000000000a', 'old2@ach.test', '{"username":"ach_old2"}'),
  ('a0000000-0000-4000-8000-00000000000b', 'old3@ach.test', '{"username":"ach_old3"}');

create schema achtest;
grant usage on schema achtest to anon, authenticated;

-- a stored test, as submit_test/import_tests would leave it (verified = server-replayed)
create function achtest.add(p_user text, p_wpm numeric, p_acc numeric, p_correct int, p_dur int default 30000, p_verified boolean default true,
  p_created timestamptz default now(), p_imported boolean default false, p_language text default 'english') returns void language sql as $$
  insert into public.typing_tests (id, user_id, created_at, mode, mode2, wpm, raw, accuracy, consistency, chars, duration_ms, words_typed,
    language, punctuation, numbers, difficulty, verified, imported)
  values (gen_random_uuid(), ('a0000000-0000-4000-8000-' || p_user)::uuid, p_created, 'time', 30, p_wpm, p_wpm + 1, p_acc, 70,
    jsonb_build_object('correct', p_correct, 'incorrect', 40, 'extra', 0, 'missed', 0), p_dur, p_correct / 5, p_language, false, false, 'normal',
    p_verified, p_imported);
$$;
create function achtest.has(p_user text, p_id text) returns boolean language sql as $$
  select exists (select 1 from public.user_achievements where user_id = ('a0000000-0000-4000-8000-' || p_user)::uuid and achievement_id = p_id);
$$;
create function achtest.verified(p_user text, p_id text) returns boolean language sql as $$
  select verified from public.user_achievements where user_id = ('a0000000-0000-4000-8000-' || p_user)::uuid and achievement_id = p_id;
$$;
create function achtest.as_user(p_user text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', 'a0000000-0000-4000-8000-' || p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-' || p_user, true);
end $$;
create function achtest.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
grant execute on all functions in schema achtest to anon, authenticated;

-- ================================================================ key-mashing never reveals a secret
select achtest.add('000000000004', 0, 0, 0);          -- every key wrong: 0 WPM = 0% accuracy
select achtest.add('000000000004', 1.2, 3.1, 2);      -- a few right by chance
select achtest.add('000000000004', 3, 3.4, 12);       -- rounds to the same number, but nowhere near a real attempt
select achtest.add('000000000004', 15, 15.5, 60);     -- same number, under 20 WPM
select achtest.add('000000000004', 9, 50.5, 30);      -- 50-51% accuracy from 30 correct characters
select achtest.add('000000000004', 60, 60.4, 300, 9000); -- right numbers, under 10 seconds
select ft_award('a0000000-0000-4000-8000-000000000004');
select ok(not achtest.has('000000000004', 'secret-mirror'), 'Mirror Pond: mashing, slow or short tests never unlock it');
select ok(not achtest.has('000000000004', 'secret-barely'), 'Barely Afloat: mashing or a handful of correct keys never unlock it');

select achtest.add('000000000004', 72.4, 72.9, 400);
select achtest.add('000000000004', 30, 50.5, 150);
select achtest.add('000000000004', 30, 51, 150, 30000, false); -- 51% is out of range (and unverified anyway)
select ft_award('a0000000-0000-4000-8000-000000000004');
select ok(achtest.verified('000000000004', 'secret-mirror'), 'Mirror Pond: a real attempt where WPM and accuracy match unlocks it, verified');
select ok(achtest.verified('000000000004', 'secret-barely'), 'Barely Afloat: a real attempt at 50-51% accuracy unlocks it, verified');

-- ================================================================ Back to the Pond follows when tests were typed
-- 35 days of daily offline practice, all reaching the server today
select achtest.add('000000000005', 40, 95, 200, 30000, false, now() - make_interval(days => d)) from generate_series(0, 34) d;
select ft_award('a0000000-0000-4000-8000-000000000005');
select ok(not achtest.has('000000000005', 'secret-comeback'), 'a month of offline practice uploaded at once is not a comeback');

select achtest.add('000000000006', 40, 95, 200, 30000, true, now() - interval '40 days');
select achtest.add('000000000006', 40, 95, 200, 30000, true, now() - interval '10 days'); -- 30 days later
select ft_award('a0000000-0000-4000-8000-000000000006');
select ok(achtest.verified('000000000006', 'secret-comeback'), 'a real 30-day gap between verified tests is a verified comeback');

-- a gap claimed by client timestamps only: still a comeback for the player, never public
select achtest.add('000000000007', 40, 95, 200, 30000, false, now() - interval '60 days');
select achtest.add('000000000007', 40, 95, 200, 30000, true);
select ft_award('a0000000-0000-4000-8000-000000000007');
select ok(achtest.has('000000000007', 'secret-comeback') and not achtest.verified('000000000007', 'secret-comeback'),
  'a gap that rests on a client timestamp unlocks the comeback unverified');
-- imported history fills the gap in
select achtest.add('000000000005', 40, 95, 200, 30000, false, now() - interval '200 days', true);
select achtest.add('000000000005', 40, 95, 200, 30000, false, now() - interval '199 days', true);
select ft_award('a0000000-0000-4000-8000-000000000005');
select ok(achtest.has('000000000005', 'secret-comeback'), 'imported history counts as practice days: a real gap before it is a comeback');

-- ================================================================ Renaissance Frog can unlock on the server
-- one unlock on each of the eight paths, with the server's own verified flags (learning and daily never verified)
insert into user_achievements (user_id, achievement_id, verified) values
  ('a0000000-0000-4000-8000-000000000008', 'wpm-30', true), ('a0000000-0000-4000-8000-000000000008', 'perfect', true),
  ('a0000000-0000-4000-8000-000000000008', 'first-test', true), ('a0000000-0000-4000-8000-000000000008', 'pb-first', true),
  ('a0000000-0000-4000-8000-000000000008', 'first-lesson', false), ('a0000000-0000-4000-8000-000000000008', 'daily-champion', false),
  ('a0000000-0000-4000-8000-000000000008', 'streak-3', true);
select ft_award('a0000000-0000-4000-8000-000000000008');
select ok(not achtest.has('000000000008', 'combo-renaissance'), 'Renaissance: seven of eight paths is not enough');
insert into user_achievements (user_id, achievement_id, verified) values ('a0000000-0000-4000-8000-000000000008', 'marathon-120', true);
select ft_award('a0000000-0000-4000-8000-000000000008');
select ok(achtest.has('000000000008', 'combo-renaissance'), 'Renaissance: one unlock on every path unlocks it on the server');
select is(achtest.verified('000000000008', 'combo-renaissance'), false, 'Renaissance is stored unverified (its learning and daily steps are)');
select is((select amount from xp_transactions where user_id = 'a0000000-0000-4000-8000-000000000008' and key = 'achievement:combo-renaissance'),
  (select xp from achievements where id = 'combo-renaissance'), 'Renaissance pays its XP');

-- ================================================================ public profiles hide undiscovered secrets
select achtest.add('000000000001', 72.4, 72.9, 400);  -- owner: Mirror Pond (verified) and First Splash
select ft_award('a0000000-0000-4000-8000-000000000001');
insert into user_achievements (user_id, achievement_id, verified) values ('a0000000-0000-4000-8000-000000000002', 'secret-mirror', true);
select ok(achtest.verified('000000000001', 'secret-mirror'), 'fixture: the owner found Mirror Pond');

select achtest.as_anon();
select ok(get_public_profile('ach_owner') -> 'achievements' ? 'first-test', 'anon: ordinary achievements are listed');
select ok(position('secret' in get_public_profile('ach_owner')::text) = 0, 'anon: nothing about any secret appears in the profile');
select achtest.as_user('000000000003');
select ok(not (get_public_profile('ach_owner') -> 'achievements' ? 'secret-mirror'), 'a signed-in visitor who has not found it does not see it');
select achtest.as_user('000000000002');
select ok(get_public_profile('ach_owner') -> 'achievements' ? 'secret-mirror', 'a visitor who found the same secret recognises it');
select achtest.as_user('000000000001');
select ok(get_public_profile('ach_owner') -> 'achievements' ? 'secret-mirror', 'the owner sees their own secret');
select is((select count(*)::int from achievements where secret), 0, 'the catalogue still hides secret rows from players');

-- ================================================================ practice totals
select is(practice_totals(), (select jsonb_build_object('tests', count(*), 'ms', sum(duration_ms)) from typing_tests
  where user_id = 'a0000000-0000-4000-8000-000000000001'), 'practice_totals: every stored test of the caller');
select achtest.as_user('000000000005');
select is((practice_totals() ->> 'tests')::int, 37, 'practice_totals counts imported history too, and only the caller''s');
select achtest.as_anon();
select throws_ok($$ select practice_totals() $$, '42501', null, 'anon cannot call practice_totals');
select throws_ok($$ select ft_achievement_catchup(10) $$, '42501', null, 'anon cannot run the catch-up');
select achtest.as_user('000000000001');
select throws_ok($$ select ft_achievement_catchup(10) $$, '42501', null, 'players cannot run the catch-up');
select throws_ok($$ select * from achievement_catchup $$, '42501', null, 'players cannot read the catch-up queue');
reset role;

-- ================================================================ catch-up: batched, resumable, XP exactly once
-- three players from before the map: unlocks without achievement XP, and tests that earn more
delete from achievement_catchup;
insert into user_achievements (user_id, achievement_id, verified, unlocked_at)
select ('a0000000-0000-4000-8000-' || u)::uuid, 'first-test', true, '2026-01-01T00:00:00Z' from unnest(array['000000000009', '00000000000a', '00000000000b']) u;
select achtest.add(u, 55, 97, 300) from unnest(array['000000000009', '00000000000a', '00000000000b']) u;
insert into achievement_catchup (user_id)
select ('a0000000-0000-4000-8000-' || u)::uuid from unnest(array['000000000009', '00000000000a', '00000000000b']) u;
create function achtest.ach_xp() returns bigint language sql as $$
  select count(*) from public.xp_transactions where key like 'achievement:%' and user_id in (select user_id from public.achievement_catchup);
$$;

select throws_ok($$ select ft_achievement_catchup(0) $$, 'P0001', 'batch size must be between 1 and 1000', 'batch size is bounded (low)');
select throws_ok($$ select ft_achievement_catchup(1001) $$, 'P0001', 'batch size must be between 1 and 1000', 'batch size is bounded (high)');

-- one player's award fails (simulated), the others go through
create function achtest.boom() returns trigger language plpgsql as $$
begin raise exception 'simulated failure'; end $$;
create trigger achtest_boom before insert on xp_transactions for each row
  when (new.user_id = 'a0000000-0000-4000-8000-00000000000b') execute function achtest.boom();

select results_eq($$ select processed, failed, remaining from ft_achievement_catchup(1) $$, $$ values (1, 0, 2) $$, 'first batch: one player, two left');
-- (interrupted here: nothing else runs until the next call)
select is(ft_achievement_catchup_status() - 'failures', '{"pending": 2, "done": 1, "failed": 0}'::jsonb, 'status shows where an interrupted run stopped');
select results_eq($$ select processed, failed, remaining from ft_achievement_catchup(10) $$, $$ values (1, 1, 0) $$, 'resumed: the rest is processed, the failure recorded');
select is(ft_achievement_catchup_status() #>> '{failures,0,error}', 'simulated failure', 'failures can be inspected');
select ok(not exists (select 1 from xp_transactions where user_id = 'a0000000-0000-4000-8000-00000000000b'), 'a failed player is left exactly as before');
select results_eq($$ select processed, failed, remaining from ft_achievement_catchup(10) $$, $$ values (0, 0, 0) $$, 'done players are not processed again');

drop trigger achtest_boom on xp_transactions;
select results_eq($$ select processed, failed, remaining from ft_achievement_catchup(10, true) $$, $$ values (1, 0, 0) $$, 'failed players can be retried');
select is(achtest.ach_xp(), (select count(*) from user_achievements u join achievements c on c.id = u.achievement_id
  where c.xp > 0 and u.user_id in (select user_id from achievement_catchup)), 'every unlocked achievement pays XP once, retroactive ones included');
select is((select count(distinct unlocked_at)::int from user_achievements where achievement_id = 'first-test' and unlocked_at = '2026-01-01T00:00:00Z'
  and user_id in (select user_id from achievement_catchup)), 1, 'earlier unlocks keep their date');
select ok(achtest.has('000000000009', 'wpm-50') and achtest.has('00000000000b', 'wpm-50'), 'players earn the achievements their stored tests qualify for');

-- running everyone again changes nothing
create temp table before_rerun as select user_id, key, amount, verified from xp_transactions where user_id in (select user_id from achievement_catchup);
update achievement_catchup set status = 'pending';
select results_eq($$ select processed from ft_achievement_catchup(10) $$, $$ values (3) $$, 'a full re-run goes through');
select is((select count(*)::int from (select user_id, key, amount, verified from xp_transactions where user_id in (select user_id from achievement_catchup)
  except select * from before_rerun) d), 0, 'a full re-run pays nothing twice');

select * from finish();
rollback;
