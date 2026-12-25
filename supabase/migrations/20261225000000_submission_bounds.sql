-- Submission bounds: reject what the table would refuse before any costly work, and cap what one account can store.
-- Forward-only: each function below is its latest definition plus the lines marked "bounds"; create or replace keeps
-- its grants. Safe on a populated database.
--   * ft_validate_test: finite created_at, integer chars, words_typed >= 0. These used to pass here and fail later
--     in submit_test, and an exception rolls the call's rate-limit counters back.
--   * submit_test / import_tests: 50 MB of stored test detail per account (20,000 one-minute tests take about 23 MB).

create or replace function public.ft_storage_full(p_user uuid) returns boolean
language sql stable set search_path = '' as $$
  select count(*) >= 20000 or coalesce(sum(pg_column_size(samples) + pg_column_size(char_stats) + pg_column_size(bigram_errors)), 0) >= 50 * 1024 * 1024
  from public.typing_tests where user_id = p_user;
$$;
revoke execute on function public.ft_storage_full(uuid) from public, anon, authenticated;

-- A non-finite date makes every later ft_award call for that account fail.
update public.typing_tests set created_at = submitted_at where not isfinite(created_at);

create or replace function public.ft_validate_test(p jsonb) returns void
language plpgsql stable set search_path = '' as $$
declare
  v_mode text;
  v_mode2 int;
  v_wpm numeric;
  v_raw numeric;
  v_dur int;
  v_correct int;
  v_words int;
  k text;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'invalid payload'; end if;
  if pg_column_size(p) > 262144 then raise exception 'payload too large'; end if;
  foreach k in array array['wpm', 'raw', 'accuracy', 'consistency', 'mode2', 'duration_ms', 'words_typed'] loop
    if jsonb_typeof(p -> k) is distinct from 'number' then raise exception 'invalid field: %', k; end if;
  end loop;
  foreach k in array array['correct', 'incorrect', 'extra', 'missed'] loop
    if jsonb_typeof(p -> 'chars' -> k) is distinct from 'number' or (p -> 'chars' ->> k)::numeric not between 0 and 100000
      or (p -> 'chars' ->> k)::int is null then -- bounds: the cast rejects 1.5 and 1.0, as the insert would
      raise exception 'invalid chars'; end if;
  end loop;
  v_mode := p ->> 'mode';
  v_mode2 := (p ->> 'mode2')::int;
  v_wpm := (p ->> 'wpm')::numeric;
  v_raw := (p ->> 'raw')::numeric;
  v_dur := (p ->> 'duration_ms')::int;
  v_correct := (p -> 'chars' ->> 'correct')::int;
  v_words := (p ->> 'words_typed')::int;
  if v_mode is null or v_mode not in ('time', 'words', 'custom', 'lesson', 'daily', 'zen') then raise exception 'invalid mode'; end if;
  if v_mode = 'time' and abs(v_dur - v_mode2 * 1000) > 1000 then raise exception 'duration does not match time mode'; end if;
  if v_wpm > v_raw + 1 then raise exception 'wpm exceeds raw'; end if;
  -- wpm characters can only come from correct characters plus the spaces after correct words
  if v_wpm * 5 * v_dur / 60000.0 > v_correct + v_words + 5 then raise exception 'wpm inconsistent with characters'; end if;
  if jsonb_typeof(p -> 'samples') is distinct from 'array' or jsonb_array_length(p -> 'samples') > v_dur / 1000 + 2 then raise exception 'invalid samples'; end if;
  if p ? 'char_stats' and (jsonb_typeof(p -> 'char_stats') <> 'object' or (select count(*) from jsonb_object_keys(p -> 'char_stats')) > 200) then
    raise exception 'invalid char_stats'; end if;
  if p ? 'bigram_errors' and (jsonb_typeof(p -> 'bigram_errors') <> 'object' or (select count(*) from jsonb_object_keys(p -> 'bigram_errors')) > 400) then
    raise exception 'invalid bigram_errors'; end if;
  if (p ->> 'created_at')::timestamptz is null or not isfinite((p ->> 'created_at')::timestamptz) then raise exception 'invalid created_at'; end if; -- bounds
  if v_words < 0 then raise exception 'invalid words_typed'; end if; -- bounds
  -- every field cast later is checked here, so nothing can fail after the (costlier) replay
  if (p ->> 'id')::uuid is null then raise exception 'invalid id'; end if;
  if v_dur not between 1000 and 3600000 or v_mode2 not between 1 and 2000 then raise exception 'invalid duration'; end if;
  if p ->> 'language' is null or p ->> 'language' not in ('english', 'spanish', 'german') then raise exception 'invalid language'; end if;
  if p ->> 'difficulty' is null or p ->> 'difficulty' not in ('easy', 'normal', 'hard') then raise exception 'invalid difficulty'; end if;
  if jsonb_typeof(p -> 'punctuation') is distinct from 'boolean' or jsonb_typeof(p -> 'numbers') is distinct from 'boolean' then raise exception 'invalid options'; end if;
  if (p ->> 'wpm')::numeric not between 0 and 300 or (p ->> 'raw')::numeric not between 0 and 350 or (p ->> 'accuracy')::numeric not between 0 and 100 then
    raise exception 'metrics out of range'; end if;
  if p ->> 'daily_date' is not null and (p ->> 'daily_date')::date is null then raise exception 'invalid daily_date'; end if;
  if p ->> 'lesson_id' is not null and not exists (select 1 from public.lessons where id = p ->> 'lesson_id') then raise exception 'invalid lesson'; end if;
end $$;

create or replace function public.submit_test(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_created timestamptz;
  v_fresh boolean;
  v_mode text;
  v_mode2 int;
  v_daily date;
  v_ch public.test_challenges;
  r jsonb;
  v_verified boolean := false;
  v_ranked boolean := false;
  v_flags text[] := '{}';
  v_wpm numeric;
  v_acc numeric;
  t record;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  perform public.ft_rate_limit(v_user, 'submit:min', 30, interval '1 minute');
  perform public.ft_rate_limit(v_user, 'submit:day', 1000, interval '1 day');
  if public.ft_storage_full(v_user) then -- bounds
    raise exception 'storage limit reached: delete old tests to keep syncing';
  end if;
  perform public.ft_validate_test(payload);
  if exists (select 1 from public.typing_tests where id = (payload ->> 'id')::uuid) then
    return jsonb_build_object('accepted', false, 'duplicate', true, 'ranked', false, 'verified', false);
  end if;
  v_mode := payload ->> 'mode';
  v_mode2 := (payload ->> 'mode2')::int;
  v_created := least((payload ->> 'created_at')::timestamptz, now());

  if payload ->> 'challenge_id' is not null then
    -- single use: the row lock makes concurrent replays of one challenge impossible
    update public.test_challenges set consumed_at = now()
      where id = (payload ->> 'challenge_id')::uuid and user_id = v_user and consumed_at is null and expires_at > now()
      returning * into v_ch;
    if v_ch.id is null then
      v_flags := v_flags || 'challenge_invalid'::text; -- unknown, expired, reused or another user's
    elsif v_ch.mode <> v_mode or v_ch.mode2 <> v_mode2 or payload ->> 'language' <> 'english' or (payload ->> 'punctuation')::boolean
      or (payload ->> 'numbers')::boolean or payload ->> 'difficulty' <> 'normal' then
      v_flags := v_flags || 'challenge_config_mismatch'::text;
    else
      begin
        if jsonb_typeof(payload -> 'keylog' -> 't') <> 'array' or jsonb_array_length(payload -> 'keylog' -> 't') > 8000 then raise exception 'bad keylog'; end if;
        r := public.ft_replay(v_ch.words, v_ch.mode, v_ch.mode2, payload -> 'keylog' ->> 'k',
               array(select x::int from jsonb_array_elements_text(payload -> 'keylog' -> 't') x));
      exception when others then
        r := jsonb_build_object('ok', false, 'reason', 'malformed keylog');
      end;
      if not (r ->> 'ok')::boolean then
        v_flags := v_flags || ('replay_rejected:' || (r ->> 'reason'));
      elsif not (r ->> 'valid')::boolean then
        v_flags := v_flags || ('invalid:' || (r ->> 'reason'));
      elsif clock_timestamp() - v_ch.issued_at < make_interval(secs => (r ->> 'duration_ms')::numeric / 1000 - 1) then
        v_flags := v_flags || 'faster_than_wall_clock'::text; -- cannot finish a 60 s test 10 s after the passage was issued
      else
        v_flags := v_flags || array(select jsonb_array_elements_text(r -> 'flags'));
        if abs((r ->> 'wpm')::numeric - (payload ->> 'wpm')::numeric) > greatest(1, 0.02 * (r ->> 'wpm')::numeric) then
          v_flags := v_flags || 'metric_mismatch'::text;
        end if;
        -- server values replace every client-claimed metric
        payload := payload || jsonb_build_object('wpm', r -> 'wpm', 'raw', r -> 'raw', 'accuracy', r -> 'accuracy', 'chars', r -> 'chars',
          'words_typed', r -> 'words_typed', 'duration_ms', r -> 'duration_ms');
        v_verified := cardinality(v_flags) = 0; -- flagged runs keep server metrics but never count as verified
        v_created := now();
      end if;
    end if;
  end if;

  v_wpm := (payload ->> 'wpm')::numeric;
  v_acc := (payload ->> 'accuracy')::numeric;
  v_fresh := v_created between now() - interval '15 minutes' and now() + interval '1 minute';
  v_daily := (payload ->> 'daily_date')::date;
  v_ranked := v_verified and cardinality(v_flags) = 0 and v_acc >= 75 and v_wpm <= 250;

  if not public.ft_insert_test(payload, v_user, v_ranked, false, v_verified, v_ch.id, v_flags, v_created) then
    return jsonb_build_object('accepted', false, 'duplicate', true, 'ranked', false, 'verified', false);
  end if;

  if v_ranked then
    insert into public.leaderboard_entries as le (user_id, mode, mode2, test_id, wpm, accuracy, duration_ms, created_at, verified)
    values (v_user, v_mode, v_mode2, (payload ->> 'id')::uuid, v_wpm, v_acc, (payload ->> 'duration_ms')::int, now(), true)
    on conflict (user_id, mode, mode2) do update
      set test_id = excluded.test_id, wpm = excluded.wpm, accuracy = excluded.accuracy,
          duration_ms = excluded.duration_ms, created_at = excluded.created_at, verified = true
      where excluded.wpm > le.wpm or not le.verified;
  end if;

  if v_mode = 'lesson' and payload ->> 'lesson_id' is not null then
    insert into public.lesson_progress as lp (user_id, lesson_id, attempts, best_wpm, best_accuracy, first_wpm, completed)
    select v_user, l.id, 1, v_wpm, v_acc, v_wpm, (v_wpm >= l.target_wpm and v_acc >= l.target_accuracy)
    from public.lessons l where l.id = payload ->> 'lesson_id'
    on conflict (user_id, lesson_id) do update set
      attempts = lp.attempts + 1,
      best_wpm = greatest(lp.best_wpm, excluded.best_wpm),
      best_accuracy = greatest(lp.best_accuracy, excluded.best_accuracy),
      completed = lp.completed or excluded.completed,
      updated_at = now();
  end if;

  -- Daily challenge: only today/yesterday (UTC), only fresh submissions; targets come from the server.
  if v_mode = 'daily' and v_fresh and v_daily between (now() at time zone 'utc')::date - 1 and (now() at time zone 'utc')::date then
    select * into t from public.ft_daily_targets(v_daily);
    insert into public.daily_challenges (challenge_date, version, target_wpm, target_accuracy)
    values (v_daily, 1, t.target_wpm, t.target_accuracy) on conflict do nothing;
    insert into public.challenge_submissions as cs (user_id, challenge_date, attempts, best_wpm, best_accuracy, completed)
    values (v_user, v_daily, 1, v_wpm, v_acc, v_wpm >= t.target_wpm and v_acc >= t.target_accuracy)
    on conflict (user_id, challenge_date) do update set
      attempts = cs.attempts + 1,
      best_wpm = greatest(cs.best_wpm, excluded.best_wpm),
      best_accuracy = greatest(cs.best_accuracy, excluded.best_accuracy),
      completed = cs.completed or excluded.completed,
      updated_at = now();
  end if;

  perform public.ft_award(v_user, (payload ->> 'id')::uuid);
  return jsonb_build_object('accepted', true, 'duplicate', false, 'ranked', v_ranked, 'verified', v_verified, 'flags', to_jsonb(v_flags),
    'wpm', v_wpm, 'accuracy', v_acc);
end $$;

create or replace function public.import_tests(payloads jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  p jsonb;
  n int := 0;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if jsonb_typeof(payloads) is distinct from 'array' or jsonb_array_length(payloads) > 200 then raise exception 'send at most 200 tests per call'; end if;
  if pg_column_size(payloads) > 4194304 then raise exception 'payload too large'; end if;
  perform public.ft_rate_limit(v_user, 'import:hour', 30, interval '1 hour');
  if (select count(*) from public.typing_tests where user_id = v_user and imported) + jsonb_array_length(payloads) > 5000 then
    raise exception 'import limit reached (5000 imported tests per account)';
  end if;
  if public.ft_storage_full(v_user) then raise exception 'storage limit reached: delete old tests to keep syncing'; end if; -- bounds
  for p in select * from jsonb_array_elements(payloads) loop
    begin
      perform public.ft_validate_test(p);
      if public.ft_insert_test(p - 'challenge_id', v_user, false, true, false, null, '{}', least((p ->> 'created_at')::timestamptz, now())) then
        n := n + 1;
      end if;
    exception when others then
      -- skip malformed rows
    end;
  end loop;
  return n;
end $$;
