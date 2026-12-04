#!/bin/sh
# Starts the nightly forecast on GitHub on time, from a server you control (GitHub's own schedule can run hours late).
# Needs GH_TOKEN: a fine-grained token for X-355/lanka-weather only, permission "Actions: Read and write". Nothing else.
# The job checks the time itself, so an extra or late start never issues a second or off-window forecast.
#
# sudo crontab -e   — times in UTC (Sri Lanka is UTC+5:30 all year). Don't use CRON_TZ: Ubuntu's cron ignores it.
#   35 12 * * * GH_TOKEN=$(cat /etc/lanka-weather/gh_token) /opt/lanka-weather/trigger-daily.sh >> /var/log/lanka-weather-trigger.log 2>&1
#   5 13 * * *  GH_TOKEN=$(cat /etc/lanka-weather/gh_token) /opt/lanka-weather/trigger-daily.sh >> /var/log/lanka-weather-trigger.log 2>&1
# = 18:05 and 18:35 Sri Lanka time. The 18:35 backup is harmless: a second run in the window keeps only the first forecast.
# Installed on the Lightsail server "polybot" (Mumbai) on 30 Nov 2026; token at /etc/lanka-weather/gh_token (root, 600).
# The token ("lanka-weather trigger") expires on 30 Nov 2027: regenerate it on GitHub and replace the file before then.
set -eu
code=$(curl -sS -o /tmp/lw-trigger.out -w '%{http_code}' -X POST \
  -H "Authorization: Bearer ${GH_TOKEN}" -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28" \
  https://api.github.com/repos/X-355/lanka-weather/actions/workflows/daily.yml/dispatches \
  -d '{"ref":"main"}')
echo "$(date -u +%FT%TZ) dispatch -> HTTP $code"
[ "$code" = "204" ] || { cat /tmp/lw-trigger.out; exit 1; }
