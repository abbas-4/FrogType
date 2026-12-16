# Achievement catch-up for existing players

Migration `20261216000000_achievement_rules.sql` changes how achievements are awarded:

- 22 new achievements.
- XP for every unlocked achievement (25, 75, 150 or 300 by tier), paid once under the ledger key `achievement:<id>`.
- Secret achievements hidden on public profiles from visitors who haven't found them.

A player's achievements are recalculated (`ft_award`) whenever they submit a test or sync. Players who don't come back would never get what their stored results already earn. The catch-up reaches them.

The migration never recalculates every player itself. It only **queues** every existing profile in `public.achievement_catchup`. An operator then works through the queue in small batches with `scripts/achievement-catchup.sh`.

## Guarantees

| | How |
|---|---|
| Bounded work per call | `ft_achievement_catchup(batch)` handles at most `batch` players (1–1000) and commits. |
| Idempotent | `ft_award` only adds rows. Unlocks are keyed `(user_id, achievement_id)` and XP rows `(user_id, key)`, so reprocessing a player changes nothing. |
| History preserved | No unlock or XP row is deleted. Existing unlocks keep their `unlocked_at`. |
| XP exactly once | One `achievement:<id>` row per unlocked achievement, enforced by `unique (user_id, key)`. |
| Resumable | Each player's status (`pending`, `done`, `failed`) is stored. A stopped run continues with the next pending player. |
| Failure isolation | Each player runs in its own subtransaction. A failure is recorded (`attempts`, `last_error`) and never undoes another player's work. |
| Safe alongside live traffic | Rows are claimed with `for update skip locked`. A player who syncs while queued just gets `ft_award` twice, which is harmless. |
| Not callable by clients | The table has RLS on with no policies. Both functions are revoked from `anon` and `authenticated`. |

## Deployment procedure

1. **Rehearse on a copy.** Restore a recent production backup into a staging project and apply the migrations there. Run the script against staging and compare the checks below before and after.
2. **Apply the migrations before merging.** Vercel deploys the web app as soon as the pull request merges, but migrations only reach production through a manual `supabase db push`. Run it first. `20261215000000` adds the catalogue and `20261216000000` adds the rules and the queue. Both are quick: the only data change is one `insert … select` that queues profile ids.
3. **Merge, so the web app deploys.** It reads `practice_totals()` for account-wide totals. If the app ever runs against a database without it (deployed first, or a local dev server pointed at production), sync still works and falls back to each device's own totals. Cumulative goals such as Deep Water then only count what that device has seen, until the migration is applied.
4. **Run the catch-up**, ideally off-peak, from a machine with `psql` and the database connection string (the direct or session-pooler URL, not the transaction pooler):

   ```bash
   DATABASE_URL='postgres://…' scripts/achievement-catchup.sh --batch 50 --yes
   ```

   It prints progress after every batch and the queue status at the end. Stopping it with Ctrl-C at any time is safe: run the same command again to continue.
5. **Retry failures**, if the final status lists any, after reading their `error`:

   ```bash
   DATABASE_URL='postgres://…' scripts/achievement-catchup.sh --retry-failed --yes
   ```

6. **Verify** with the checks below. Once `pending` and `failed` are both 0, the queue can stay; it costs nothing. If you'd rather tidy up, a later migration can drop it.

Batch size is a trade-off between lock time and total runtime. `ft_award` on a heavy account (thousands of tests) takes tens of milliseconds, so 50 players per call commits well under a second. `--pause` spaces the batches out (default 0.5 s).

## Inspecting progress

```sql
select public.ft_achievement_catchup_status();
-- {"pending": 0, "done": 312, "failed": 0, "failures": []}

select user_id, attempts, last_error, finished_at
from public.achievement_catchup where status = 'failed' order by finished_at;
```

## Checks

Run these before and after. Unlock rows may only grow, achievement XP rows must match unlocks one for one, and no key may repeat.

```sql
select count(*) from public.user_achievements;
select count(*) from public.xp_transactions where key like 'achievement:%';
select count(*) from public.user_achievements u join public.achievements c on c.id = u.achievement_id where c.xp > 0;
select user_id, key, count(*) from public.xp_transactions group by 1, 2 having count(*) > 1; -- must be empty
```

## Rolling back

The catch-up only adds rows that `ft_award` would add on the player's next sync anyway, so there's nothing to undo. To stop, interrupt the script. To abandon the remaining work entirely, run `update public.achievement_catchup set status = 'done' where status = 'pending';`. The affected players then catch up on their own when they next sync.
