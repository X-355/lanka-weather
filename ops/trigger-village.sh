#!/bin/sh
# Starts the village rain forecast on GitHub by the clock, from a server you control: a backup.
# It normally starts by itself when the evening forecast finishes (about 18:16 Sri Lanka time); GitHub can miss that.
# Harmless when it already ran: the job saves one set a day ("already saved") and nothing after 22:00.
# Uses the same token as trigger-daily.sh (fine-grained, X-355/lanka-weather only, "Actions: Read and write").
#
# sudo crontab -e   — times in UTC (19:05 and 20:05 Sri Lanka time):
#   35 13,14 * * * GH_TOKEN=$(cat /etc/lanka-weather/gh_token) /opt/lanka-weather/trigger-village.sh >> /var/log/lanka-weather-trigger.log 2>&1
set -eu
# One line per command (no "\" continuations): pasting into a browser SSH window can add blank lines, which
# would cut a continued command in half ("curl: no URL specified", seen 29 Dec 2026).
URL=https://api.github.com/repos/X-355/lanka-weather/actions/workflows/village_rain.yml/dispatches
code=$(curl -sS -o /tmp/lw-trigger-village.out -w '%{http_code}' -X POST -H "Authorization: Bearer ${GH_TOKEN}" -H "Accept: application/vnd.github+json" "$URL" -d '{"ref":"main","inputs":{"dry_run":"false"}}')
echo "$(date -u +%FT%TZ) village dispatch -> HTTP $code"
[ "$code" = "204" ] || { cat /tmp/lw-trigger-village.out; exit 1; }
