-- Username sign-in: stop password spraying through email_for_sign_in.
-- Forward-only: 20261126000000_username_sign_in.sql stays untouched.
--
-- The earlier version throttled only per target account (10 checks / 15 min), so one caller could spray a common
-- password across every public username, and failed guesses never reach GoTrue's own sign-in limits. This version
-- adds three server-side controls; none of them trusts a client-supplied header or IP:
--
-- 1. A shared budget for every caller (anon and authenticated alike): 30 password checks per 5 minutes in total,
--    the same as GoTrue's per-IP sign_in_sign_ups default, counted before the account lookup. Switching usernames,
--    opening new anonymous sessions or creating throwaway accounts all draw from the same budget, and the single
--    counter row's lock serializes concurrent requests, so they cannot overshoot it. When it is spent, username
--    sign-in pauses for everyone until the window ends (never a permanent lockout); email sign-in, which goes
--    through GoTrue, is unaffected and the app points users to it.
-- 2. At most one password check per transaction, so a transport that runs several calls in one transaction cannot
--    multiply checks or roll the counters back after the work is done.
-- 3. Only a direct PostgREST POST /rpc/email_for_sign_in may check a password. request.path is set by PostgREST
--    from the request itself, not by the client, so GraphQL (POST /rpc/graphql running aliased mutations) and any
--    other transport get null without a lookup or a bcrypt check.
--
-- The per-account limit (10 checks per 15 minutes) stays as a second bound on guesses against any one account.
create or replace function public.email_for_sign_in(p_username text, p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_email text;
  v_hash text;
  v_hits int;
begin
  if p_username is null or p_username !~ '^[A-Za-z0-9_]{3,20}$' or p_password is null or length(p_password) > 72 then
    return null;
  end if;
  if current_setting('request.path', true) is distinct from '/rpc/email_for_sign_in' then return null; end if;
  -- marker = this transaction's id. A transaction-local set_config would be undone when this function (which has a
  -- SET clause) returns, and a pooled connection's next transaction has a different id, so the marker never leaks.
  if current_setting('frogtype.sign_in_xact', true) = pg_current_xact_id()::text then return null; end if;
  perform set_config('frogtype.sign_in_xact', pg_current_xact_id()::text, false);

  insert into public.anon_rate_limits as r (action, window_start, hits) values ('username-sign-in', clock_timestamp(), 1)
  on conflict (action) do update set
    hits = case when r.window_start <= clock_timestamp() - interval '5 minutes' then 1 else r.hits + 1 end,
    window_start = case when r.window_start <= clock_timestamp() - interval '5 minutes' then clock_timestamp() else r.window_start end
  returning hits into v_hits;
  if v_hits > 30 then
    raise exception 'rate limited: too many requests, try again later' using errcode = 'P0001', hint = 'username-sign-in';
  end if;

  select u.id, u.email, u.encrypted_password into v_id, v_email, v_hash
  from public.profiles p join auth.users u on u.id = p.id
  where lower(p.username) = lower(p_username);
  if v_id is null then return null; end if;
  perform public.ft_rate_limit(v_id, 'username-sign-in', 10, interval '15 minutes');
  if coalesce(v_hash, '') = '' or extensions.crypt(p_password, v_hash) is distinct from v_hash then return null; end if;
  return v_email;
end $$;

revoke execute on function public.email_for_sign_in(text, text) from public, anon, authenticated;
grant execute on function public.email_for_sign_in(text, text) to anon, authenticated;
