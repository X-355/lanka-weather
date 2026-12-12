#!/bin/sh
# Starts the 3-hourly "Deploy site" refresh (sky forecast grid, rivers, reservoirs) from a server you control.
# GitHub's own schedule for pages.yml skips most slots (often only 1–3 runs a day instead of 8), so the live data goes stale.
# Uses the same token as trigger-daily.sh (fine-grained, X-355/lanka-weather only, "Actions: Read and write").
# The refresh only reads the repo and deploys Pages; it writes no data, so an extra run is harmless.
#
# sudo crontab -e   — times in UTC, same slots as the schedule in pages.yml (07:10, 10:10 … Sri Lanka time):
#   40 1-22/3 * * * GH_TOKEN=$(cat /etc/lanka-weather/gh_token) /opt/lanka-weather/trigger-pages.sh >> /var/log/lanka-weather-trigger.log 2>&1
set -eu
code=$(curl -sS -o /tmp/lw-trigger-pages.out -w '%{http_code}' -X POST \
  -H "Authorization: Bearer ${GH_TOKEN}" -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28" \
  https://api.github.com/repos/X-355/lanka-weather/actions/workflows/pages.yml/dispatches \
  -d '{"ref":"main"}')
echo "$(date -u +%FT%TZ) pages dispatch -> HTTP $code"
[ "$code" = "204" ] || { cat /tmp/lw-trigger-pages.out; exit 1; }
