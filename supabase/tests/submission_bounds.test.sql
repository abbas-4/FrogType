-- 20261225000000_submission_bounds.sql: nothing may fail after the replay, and stored detail is capped per account.
-- Synthetic users only; rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values ('b0111111-1111-1111-1111-111111111111', 'bounds@sec.test', '{"username":"s_bounds"}');

create function pg_temp.p(patch jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('id', gen_random_uuid(), 'created_at', now(), 'mode', 'words', 'mode2', 25, 'wpm', 40, 'raw', 42, 'accuracy', 99,
    'consistency', 80, 'chars', '{"correct": 100, "incorrect": 0, "extra": 0, "missed": 0}'::jsonb, 'duration_ms', 20000, 'words_typed', 25,
    'language', 'english', 'punctuation', false, 'numbers', false, 'difficulty', 'normal', 'samples', '[]'::jsonb) || patch;
$$;

select lives_ok($$select public.ft_validate_test(pg_temp.p())$$, 'an ordinary test is valid');
select throws_ok($$select public.ft_validate_test(pg_temp.p('{"created_at": "-infinity"}'))$$, 'invalid created_at');
select throws_ok($$select public.ft_validate_test(pg_temp.p('{"words_typed": -1, "wpm": 0}'))$$, 'invalid words_typed');
select throws_ok($$select public.ft_validate_test(pg_temp.p('{"chars": {"correct": 100, "incorrect": 1.0, "extra": 0, "missed": 0}}'))$$, '22P02', null, 'chars must be integers');

select set_config('request.jwt.claims', '{"sub":"b0111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is(public.import_tests(jsonb_build_array(pg_temp.p(), pg_temp.p('{"created_at": "-infinity"}'))), 1, 'an import skips a row with an infinite date');
select is(public.submit_test(pg_temp.p()) -> 'accepted', 'true'::jsonb, 'an account under the cap can submit');

-- incompressible detail, as a hostile client would send: 220 rows of about 250 KB
insert into public.typing_tests (id, user_id, created_at, mode, mode2, wpm, raw, accuracy, consistency, chars, duration_ms, words_typed,
  language, punctuation, numbers, difficulty, samples)
select gen_random_uuid(), 'b0111111-1111-1111-1111-111111111111', now(), 'zen', 1, 0, 0, 99, 80, '{}', 1000, 0, 'english', false, false, 'normal', junk
from generate_series(1, 220), (select jsonb_build_array(string_agg(md5(n::text), '')) as junk from generate_series(1, 7800) n) j;

select throws_ok($$select public.submit_test(pg_temp.p())$$, 'storage limit reached: delete old tests to keep syncing');
select throws_ok($$select public.import_tests(jsonb_build_array(pg_temp.p()))$$, 'storage limit reached: delete old tests to keep syncing');
delete from public.typing_tests where samples <> '[]' and user_id = 'b0111111-1111-1111-1111-111111111111';
select is(public.submit_test(pg_temp.p()) -> 'accepted', 'true'::jsonb, 'deleting tests frees the space');

select * from finish();
rollback;
