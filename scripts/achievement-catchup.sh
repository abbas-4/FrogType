#!/usr/bin/env bash
# Works through public.achievement_catchup (queued by migration 20261216000000) a small batch at a time, so existing
# players get the achievements and XP their stored results already earn. Safe to stop (Ctrl-C) and run again: every
# batch commits on its own, finished players are never redone, and ft_award is idempotent anyway.
#
#   DATABASE_URL=postgres://... scripts/achievement-catchup.sh [--batch 50] [--pause 0.5] [--retry-failed] [--yes]
#
# --retry-failed  reprocesses players whose last attempt failed; run it after the main pass (see the final status)
# --yes           required for any host other than localhost/127.0.0.1, so a remote database is never hit by accident
# Full procedure: docs/achievement-catchup.md
set -euo pipefail

batch=50
pause=0.5
retry=false
yes=false
while [ $# -gt 0 ]; do
  case "$1" in
    --batch) batch="$2"; shift 2 ;;
    --pause) pause="$2"; shift 2 ;;
    --retry-failed) retry=true; shift ;;
    --yes) yes=true; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

: "${DATABASE_URL:?set DATABASE_URL to the database to process}"
case "$batch" in '' | *[!0-9]*) echo "--batch must be a whole number" >&2; exit 2 ;; esac

host=$(printf '%s' "$DATABASE_URL" | sed -E 's#^[a-z]+://([^@/]*@)?([^:/?]+).*#\2#')
if [ "$host" != "localhost" ] && [ "$host" != "127.0.0.1" ] && [ "$yes" != true ]; then
  echo "Refusing to run against $host without --yes." >&2
  exit 2
fi

sql() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -tA -F ' ' -c "set statement_timeout = '5min'" -c "$1"; }

echo "Catch-up on $host: batches of $batch, retry failed: $retry"
total_done=0
total_failed=0
while :; do
  out=$(sql "select processed, failed, remaining from public.ft_achievement_catchup($batch, $retry)") # a failed call stops the run
  read -r processed failed remaining <<<"$out"
  total_done=$((total_done + processed))
  total_failed=$((total_failed + failed))
  echo "$(date -u +%H:%M:%S) processed $processed, failed $failed, still pending $remaining"
  # nothing left to pick; in a retry pass, stop once a batch succeeds for nobody so a persistent failure cannot loop
  if [ "$processed" -eq 0 ] && { [ "$remaining" -eq 0 ] || [ "$retry" = true ]; }; then break; fi
  sleep "$pause"
done

echo "Done: $total_done processed, $total_failed failed this run."
sql "select jsonb_pretty(public.ft_achievement_catchup_status())"
