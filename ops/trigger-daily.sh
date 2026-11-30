#!/bin/sh
# Starts the nightly forecast on GitHub on time, from a server you control (GitHub's own schedule can run hours late).
# Needs GH_TOKEN: a fine-grained token for X-355/lanka-weather only, permission "Actions: Read and write". Nothing else.
# The job checks the time itself, so an extra or late start never issues a second or off-window forecast.
#
# crontab -e   (CRON_TZ keeps it at 18:05 Sri Lanka time whatever the server's clock zone):
#   CRON_TZ=Asia/Colombo
#   5 18 * * * GH_TOKEN=$(cat /etc/lanka-weather/gh_token) /opt/lanka-weather/trigger-daily.sh >> /var/log/lanka-weather-trigger.log 2>&1
#   35 18 * * * GH_TOKEN=$(cat /etc/lanka-weather/gh_token) /opt/lanka-weather/trigger-daily.sh >> /var/log/lanka-weather-trigger.log 2>&1
# (The 18:35 backup is harmless: a second run inside the window keeps only the first forecast.)
set -eu
code=$(curl -sS -o /tmp/lw-trigger.out -w '%{http_code}' -X POST \
  -H "Authorization: Bearer ${GH_TOKEN}" -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28" \
  https://api.github.com/repos/X-355/lanka-weather/actions/workflows/daily.yml/dispatches \
  -d '{"ref":"main"}')
echo "$(date -u +%FT%TZ) dispatch -> HTTP $code"
[ "$code" = "204" ] || { cat /tmp/lw-trigger.out; exit 1; }
