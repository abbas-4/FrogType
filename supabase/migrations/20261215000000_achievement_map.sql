-- Achievement map, part 1: the catalogue. 22 new achievements (35 in all, 6 of them secret).
--   * catalogue rows carry their path (branch), rarity (tier), XP reward and whether they are secret
--   * secret catalogue rows are hidden from the API until earned (earned rows stay readable to their owner)
-- The rules that award them, and the catch-up queue for existing players, are in 20261216000000_achievement_rules.sql.
-- Keep in sync with src/domain/achievements.ts (tests/achievements.test.ts checks ids, titles, tiers, branches and XP).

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
