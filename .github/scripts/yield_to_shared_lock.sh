#!/usr/bin/env bash
# Used by the landslide v2 archive downloads (imerg_grid.yml, ecmwf_runs.yml, rain_v2_imerg.yml), which never join the "data-writes"
# concurrency group. They give way to it instead: before starting and before pushing they wait while any workflow of
# that group (the nightly forecast, the monthly retrain, ...) is running or queued, never start or push during
# 17:30–22:30 Sri Lanka time, and on the 2nd of the month wait for the retrain (starts ~02:47) to finish.
# The downloads wait; the forecast and the retrain never do.
#   yield_to_shared_lock.sh start   -> writes skip=true|false to $GITHUB_OUTPUT (skip: try again at the next run)
#   yield_to_shared_lock.sh push 60 -> waits until it is safe to push; after 60 min it gives up and pushes nothing
# (the second argument is the longest wait in minutes; default 180).
set -uo pipefail
MODE="${1:-start}"
REPO="${GITHUB_REPOSITORY:-X-355/lanka-weather}"
# every workflow in the "data-writes" group (keep in step with `grep -l data-writes .github/workflows/*.yml`)
SHARED="daily.yml train.yml amounts.yml amounts_tonight.yml imerg.yml gazetteer.yml"

slt() { TZ=Asia/Colombo date +%H%M; }
busy() {
  for wf in $SHARED; do
    for st in in_progress queued; do
      n=$(gh api "repos/$REPO/actions/workflows/$wf/runs?status=$st&per_page=1" --jq '.total_count' 2>/dev/null || echo 1)
      [ "$n" != "0" ] && { echo "waiting: $wf is $st"; return 0; }
    done
  done
  return 1
}
evening() { t=$((10#$(slt))); [ "$t" -ge 1730 ] && [ "$t" -lt 2230 ]; }
retrain_pending() {   # 2nd of the month, 02:30–06:00 Sri Lanka time, and this month's retrain not finished yet
  d=$(TZ=Asia/Colombo date +%d); t=$((10#$(slt)))
  [ "$d" = "02" ] && [ "$t" -ge 230 ] && [ "$t" -lt 600 ] || return 1
  s=$(gh api "repos/$REPO/actions/workflows/train.yml/runs?per_page=1&created=>=$(date -u +%Y-%m-01)" \
        --jq '.workflow_runs[0].status // "none"' 2>/dev/null || echo none)
  [ "$s" = "completed" ] && return 1
  echo "waiting: monthly retrain not finished ($s)"; return 0
}
out() { [ -n "${GITHUB_OUTPUT:-}" ] && echo "$1" >> "$GITHUB_OUTPUT"; echo "$1"; }

deadline=$(( $(date +%s) + ${2:-180} * 60 ))
while true; do
  if evening; then
    if [ "$MODE" = "start" ]; then out "skip=true"; echo "17:30–22:30 Sri Lanka time: no download now"; exit 0; fi
    echo "waiting: evening window"
  elif ! busy && ! retrain_pending; then
    out "skip=false"; exit 0
  fi
  if [ "$(date +%s)" -gt "$deadline" ]; then
    out "skip=true"; echo "still not clear after ${2:-180} min: giving way (nothing done this time)"; exit 0
  fi
  sleep 60
done
