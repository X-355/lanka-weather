#!/bin/sh
# Starts the monthly retrain (train.yml) on time from the Lightsail server; GitHub's own schedule has run hours or a day late.
# Uses the same token as trigger-daily.sh (fine-grained, X-355/lanka-weather only, "Actions: Read and write").
# GitHub's schedule stays as a backup: its run skips itself if the model was already retrained this month.
#
# sudo crontab -e   — UTC, same time as train.yml (the 1st at 21:17 UTC = the 2nd at 02:47 Sri Lanka time):
#   17 21 1 * * GH_TOKEN=$(cat /etc/lanka-weather/gh_token) /opt/lanka-weather/trigger-train.sh >> /var/log/lanka-weather-trigger.log 2>&1
set -eu
code=$(curl -sS -o /tmp/lw-trigger-train.out -w '%{http_code}' -X POST -H "Authorization: Bearer ${GH_TOKEN}" -H "Accept: application/vnd.github+json" https://api.github.com/repos/X-355/lanka-weather/actions/workflows/train.yml/dispatches -d '{"ref":"main"}')
echo "$(date -u +%FT%TZ) train dispatch -> HTTP $code"
[ "$code" = "204" ] || { cat /tmp/lw-trigger-train.out; exit 1; }
