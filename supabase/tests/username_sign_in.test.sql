-- pgTAP tests for username sign-in (20261126000000_username_sign_in.sql, 20261129000000_username_sign_in_throttle.sql)
-- and case-insensitive username uniqueness. Synthetic users; everything is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(25);

insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('b0000000-0000-4000-8000-000000000001', 'usn-alice@test.local', extensions.crypt('Alice-Passw0rd', extensions.gen_salt('bf')), '{"username":"Usn_Alice"}'),
  ('b0000000-0000-4000-8000-000000000002', 'usn-bob@test.local', extensions.crypt('Bob-Passw0rd', extensions.gen_salt('bf')), '{"username":"usn_bob"}'),
  ('b0000000-0000-4000-8000-000000000003', 'usn-carol@test.local', extensions.crypt('Carol-Passw0rd', extensions.gen_salt('bf')), '{"username":"usn_carol"}');

-- One PostgREST request = one transaction with request.path set by PostgREST. pgTAP runs in a single transaction,
-- so this helper starts each call as a fresh request: it clears the once-per-transaction marker and sets the path.
create function pg_temp.req(p_username text, p_password text, p_path text default '/rpc/email_for_sign_in') returns text
language plpgsql as $$
begin
  perform set_config('frogtype.sign_in_xact', '', false);
  perform set_config('request.path', p_path, true);
  return public.email_for_sign_in(p_username, p_password);
end $$;
grant execute on function pg_temp.req(text, text, text) to anon, authenticated;
create function pg_temp.budget() returns int language sql as $$ select coalesce((select hits from public.anon_rate_limits where action = 'username-sign-in'), 0) $$;

-- ================================================================ uniqueness (database level)
select throws_ok($$ update profiles set username = 'USN_ALICE' where id = 'b0000000-0000-4000-8000-000000000002' $$, '23505', null,
  'a username differing only in case belongs to one account');

-- ================================================================ anonymous sign-in form (legitimate use)
set local role anon;
select is(pg_temp.req('usn_alice', 'Alice-Passw0rd'), 'usn-alice@test.local', 'anon: username + right password returns the email');
select is(pg_temp.req('USN_ALICE', 'Alice-Passw0rd'), 'usn-alice@test.local', 'anon: the username is matched case-insensitively');
select is(pg_temp.req('usn_alice', 'Bob-Passw0rd'), null, 'anon: a wrong password returns nothing');
select is(pg_temp.req('usn_nobody', 'Alice-Passw0rd'), null, 'anon: an unknown username returns nothing');
select is(pg_temp.req('usn-alice@test.local', 'Alice-Passw0rd'), null, 'anon: an email or malformed name returns nothing');
select is(pg_temp.req('usn_alice', null), null, 'anon: a missing password returns nothing');
reset role;
select is(pg_temp.budget(), 4, 'every password check, including unknown names, draws from the shared budget (malformed input does not)');

-- ================================================================ only a direct /rpc/email_for_sign_in request checks a password
set local role anon;
select is(pg_temp.req('usn_alice', 'Alice-Passw0rd', '/rpc/graphql'), null, 'GraphQL (/rpc/graphql) gets nothing, even with the right password');
select is(pg_temp.req('usn_alice', 'Alice-Passw0rd', null), null, 'no request path (not a PostgREST request) gets nothing');
reset role;
select is(pg_temp.budget(), 4, 'refused transports run no check and spend no budget');

-- ================================================================ one password check per transaction
set local role anon;
select is(pg_temp.req('usn_alice', 'Alice-Passw0rd'), 'usn-alice@test.local', 'first check in a transaction runs');
select is(public.email_for_sign_in('usn_alice', 'Alice-Passw0rd'), null, 'a second check in the same transaction gets nothing, even with the right password');
reset role;
select is(pg_temp.budget(), 5, 'the refused second check spent no budget');

-- ================================================================ per-account limit: 10 checks per account per 15 minutes (bob)
set local role anon;
select is((select count(*) from generate_series(1, 9) where pg_temp.req('usn_bob', 'Wrong-Passw0rd') is null), 9::bigint,
  'wrong passwords answer null under the per-account limit (checks 1-9)');
select is(pg_temp.req('usn_bob', 'Bob-Passw0rd'), 'usn-bob@test.local', 'the right password still works (check 10)');
select throws_like($$ select pg_temp.req('usn_bob', 'Bob-Passw0rd') $$, 'rate limited%', 'check 11 on that account is refused');
reset role;

-- ================================================================ shared budget: 30 checks per 5 minutes across every caller
-- 15 checks so far. Spend the rest by spraying other names, as an attacker switching usernames would.
set local role anon;
select is((select count(*) from generate_series(1, 15) g where pg_temp.req('spray_' || g, 'Password1') is null), 15::bigint,
  'checks 16-30 are answered (unknown names)');
select throws_like($$ select pg_temp.req('usn_carol', 'Carol-Passw0rd') $$, 'rate limited%',
  'check 31 is refused for a fresh account, even with the right password: switching usernames does not help');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_like($$ select pg_temp.req('usn_carol', 'Carol-Passw0rd') $$, 'rate limited%',
  'a signed-in caller draws from the same budget');
reset role;
select is(pg_temp.budget(), 30, 'refused calls do not move the counter past the budget');

-- ================================================================ the pause ends with the window (no permanent lockout)
update public.anon_rate_limits set window_start = clock_timestamp() - interval '6 minutes' where action = 'username-sign-in';
set local role anon;
select is(pg_temp.req('usn_carol', 'Carol-Passw0rd'), 'usn-carol@test.local', 'after 5 minutes username sign-in works again');
reset role;
select is(pg_temp.budget(), 1, 'the new window starts counting from 1');

-- ================================================================ privileges
select ok(not has_table_privilege('anon', 'public.anon_rate_limits', 'select,insert,update,delete'),
  'anon cannot read or reset the shared counter directly');
select ok(not has_table_privilege('authenticated', 'public.anon_rate_limits', 'select,insert,update,delete'),
  'authenticated cannot read or reset the shared counter directly');

select * from finish();
rollback;
