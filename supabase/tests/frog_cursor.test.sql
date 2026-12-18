-- pgTAP tests for 20261218000000_frog_cursor.sql: the frog_cursor flag is stored from live submissions, and Tongue
-- Twister unlocks once, unverified, only from a real attempt typed with it on.
-- Synthetic users only. Everything runs inside one transaction and is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('f0000000-0000-4000-8000-000000000001', 'frog@cursor.test', '{"username":"frog_on","public_profile":true}'),
  ('f0000000-0000-4000-8000-000000000002', 'short@cursor.test', '{"username":"frog_short"}'),
  ('f0000000-0000-4000-8000-000000000003', 'plain@cursor.test', '{"username":"frog_off"}');

create schema frogtest;
grant usage on schema frogtest to anon, authenticated;

-- a live test as the client sends it; p_frog is the raw JSON value of frog_cursor (null: key left out)
create function frogtest.payload(p_frog jsonb, p_correct int default 200, p_dur int default 30000, p_mode text default 'time') returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'created_at', now(), 'mode', p_mode, 'mode2', case when p_mode = 'time' then p_dur / 1000 else 25 end,
    'wpm', round(p_correct / 5.0 / (p_dur / 60000.0), 2), 'raw', round(p_correct / 5.0 / (p_dur / 60000.0), 2) + 1, 'accuracy', 95, 'consistency', 70,
    'chars', jsonb_build_object('correct', p_correct, 'incorrect', 5, 'extra', 0, 'missed', 0),
    'duration_ms', p_dur, 'words_typed', p_correct / 5, 'language', 'english', 'punctuation', false, 'numbers', false,
    'difficulty', 'normal', 'samples', '[]'::jsonb) || coalesce(jsonb_build_object('frog_cursor', p_frog), '{}');
$$;
create function frogtest.as_user(p_user text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', 'f0000000-0000-4000-8000-' || p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'f0000000-0000-4000-8000-' || p_user, true);
end $$;
create function frogtest.has(p_user text) returns boolean language sql as $$
  select exists (select 1 from public.user_achievements where user_id = ('f0000000-0000-4000-8000-' || p_user)::uuid and achievement_id = 'secret-frog-cursor');
$$;
grant execute on all functions in schema frogtest to anon, authenticated;

-- ================================================================ the column
select col_not_null('public', 'typing_tests', 'frog_cursor', 'typing_tests.frog_cursor is not null');
select col_default_is('public', 'typing_tests', 'frog_cursor', 'false', 'typing_tests.frog_cursor defaults to false (no retroactive unlocks)');

-- ================================================================ regular cursor: stored false, no secret
select frogtest.as_user('000000000003');
select submit_test(frogtest.payload(null));
select submit_test(frogtest.payload('false'));
select submit_test(frogtest.payload('"true"')); -- a string is not JSON true
reset role;
select is((select count(*)::int from typing_tests where user_id = 'f0000000-0000-4000-8000-000000000003' and not frog_cursor), 3,
  'tests without frog_cursor = true are stored with the flag off');
select ok(not frogtest.has('000000000003'), 'the regular cursor never unlocks Tongue Twister');

-- ================================================================ frog on, but not a real attempt
select frogtest.as_user('000000000002');
select submit_test(frogtest.payload('true', 49));                 -- 49 correct characters
select submit_test(frogtest.payload('true', 60, 9000, 'words'));  -- under 10 seconds
reset role;
select is((select count(*)::int from typing_tests where user_id = 'f0000000-0000-4000-8000-000000000002' and frog_cursor), 2, 'the flag is stored from a live submission');
select ok(not frogtest.has('000000000002'), 'short or nearly empty frog tests do not unlock it');
-- imported history is never rewarded
select frogtest.as_user('000000000002');
select import_tests(jsonb_build_array(frogtest.payload('true')));
reset role;
select ok(not frogtest.has('000000000002'), 'an imported frog test does not unlock it');

-- ================================================================ frog on through a real attempt
select frogtest.as_user('000000000001');
select submit_test(frogtest.payload('true'));
reset role;
select ok(frogtest.has('000000000001'), 'a real attempt with Frog Cursor on unlocks Tongue Twister');
select is((select verified from user_achievements where user_id = 'f0000000-0000-4000-8000-000000000001' and achievement_id = 'secret-frog-cursor'), false,
  'it is stored unverified: the flag is the client''s word');
select is((select amount from xp_transactions where user_id = 'f0000000-0000-4000-8000-000000000001' and key = 'achievement:secret-frog-cursor'), 25,
  'it pays its catalogue XP');

-- ================================================================ once only
select frogtest.as_user('000000000001');
select submit_test(frogtest.payload('true'));
select sync_progress();
reset role;
select is((select count(*)::int from user_achievements where user_id = 'f0000000-0000-4000-8000-000000000001' and achievement_id = 'secret-frog-cursor'), 1,
  'more frog tests and syncs keep one unlock');
select is((select count(*)::int from xp_transactions where user_id = 'f0000000-0000-4000-8000-000000000001' and key = 'achievement:secret-frog-cursor'), 1,
  'and pay its XP once');

-- ================================================================ stays secret
select ok(not (get_public_profile('frog_on') -> 'achievements' ? 'secret-frog-cursor'), 'an unverified secret is not shown on the public profile');
select frogtest.as_user('000000000003');
select is((select count(*)::int from achievements where id = 'secret-frog-cursor'), 0, 'players cannot read the secret catalogue row');
reset role;

select * from finish();
rollback;
