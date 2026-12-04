#!/bin/bash
# Deploy both canisters to a local ICP network and check the record's rules and the website.
set -euo pipefail
cd "$(dirname "$0")"
icp network start -d
icp deploy
REC=$(icp canister status record --id-only)
WEB=$(icp canister status website --id-only)
GW=$(icp network status --json | python3 -c 'import json,sys;print(json.load(sys.stdin)["gateway_url"].rstrip("/"))')
echo "record=$REC website=$WEB gateway=$GW"
pass=0; fail=0
check() { if [ "$2" = "$3" ]; then echo "PASS $1"; pass=$((pass+1)); else echo "FAIL $1: expected [$3] got [$2]"; fail=$((fail+1)); fi; }
has() { if echo "$2" | grep -q -- "$3"; then echo "PASS $1"; pass=$((pass+1)); else echo "FAIL $1: [$2] lacks [$3]"; fail=$((fail+1)); fi; }

# Dates in Sri Lanka time
TOMORROW=$(TZ=Asia/Colombo date -d tomorrow +%F)
TODAY=$(TZ=Asia/Colombo date +%F)
FAR=$(TZ=Asia/Colombo date -d '+5 days' +%F)

# Two identities: the writer, and someone else
icp identity new writer --storage plaintext >/dev/null 2>&1 || true
icp identity new stranger --storage plaintext >/dev/null 2>&1 || true
WP=$(icp identity principal --identity writer)

# Before a writer is chosen, nobody can add
has "no writer yet" "$(icp canister call record add "(\"$TOMORROW\", \"{}\")" --identity writer 2>&1)" "not the writer"
# Only a controller can choose the writer
has "stranger can't choose writer" "$(icp canister call record setWriter "(principal \"$WP\")" --identity stranger 2>&1)" "only a controller"
icp canister call record setWriter "(principal \"$WP\")" >/dev/null
has "writer is set" "$(icp canister call record writerKey '()' --query)" "$WP"

BODY='{\"target_date\":\"'$TOMORROW'\",\"districts\":[{\"town\":\"colombo\",\"p_rain\":\"0.71\"}]}'
has "stranger can't add" "$(icp canister call record add "(\"$TOMORROW\", \"$BODY\")" --identity stranger 2>&1)" "not the writer"
# The real nightly path: a ledger entry made by forecast_record.py, passed as a Candid args file
python3 - "$TOMORROW" <<'PY'
import json, sys
sys.path.insert(0, ".")
import forecast_record as f
day = sys.argv[1]
e = f.entry(sorted({r["target_date"] for r in __import__("csv").DictReader(f.LEDGER.open()) if r["issue_slot"] == "evening"})[-1])
e["target_date"] = day
t = json.dumps(e, separators=(",", ":"), sort_keys=True).replace("\\", "\\\\").replace('"', '\\"')
open("/tmp/args", "w").write(f'("{day}", "{t}")')
PY
has "writer adds tomorrow (real entry, args file)" "$(icp canister call record add --args-file /tmp/args --identity writer 2>&1)" "ok"
has "can't replace" "$(icp canister call record add "(\"$TOMORROW\", \"{\\\"x\\\":1}\")" --identity writer 2>&1)" "already recorded"
has "too late for today" "$(icp canister call record add "(\"$TODAY\", \"$BODY\")" --identity writer 2>&1)" "too late"
has "too early for 5 days ahead" "$(icp canister call record add "(\"$FAR\", \"$BODY\")" --identity writer 2>&1)" "too early"
has "bad date" "$(icp canister call record add "(\"2026-02-30\", \"$BODY\")" --identity writer 2>&1)" "real date"
has "bad format" "$(icp canister call record add "(\"5/12/2026\", \"$BODY\")" --identity writer 2>&1)" "real date"
has "empty" "$(icp canister call record add "(\"$TOMORROW\", \"\")" --identity writer 2>&1)" "empty or too long"
has "get returns entry" "$(icp canister call record getConfirmed "(\"$TOMORROW\")")" "colombo"
has "entry has all districts" "$(icp canister call record get "(\"$TOMORROW\")" --query)" "ratnapura"
has "days lists it" "$(icp canister call record days '()' --query)" "$TOMORROW"

# Web reads of the record (raw gateway)
J=$(curl -s -H "Host: $REC.raw.localhost" "$GW/$TOMORROW" || true)
has "record over http" "$J" "\"forecast\":{\"districts\""
python3 -c "import json,sys; d=json.loads(sys.argv[1]); assert d['day']=='$TOMORROW' and len(d['forecast']['districts'])==25; print('PASS record JSON parses, 25 districts')" "$J" && pass=$((pass+1)) || { echo "FAIL record JSON"; fail=$((fail+1)); }
has "record list over http" "$(curl -s -H "Host: $REC.raw.localhost" "$GW/")" "$TOMORROW"
has "cors header" "$(curl -s -D - -o /dev/null -H "Host: $REC.raw.localhost" "$GW/")" "access-control-allow-origin: \*"

# Website through the verifying gateway
for p in / /assets/app.js /assets/i18n-text.json /data/forecast.json /data/landslide_soil.json; do
  code=$(curl -s -o /dev/null -w "%{http_code}" -H "Host: $WEB.localhost" "$GW$p")
  check "website $p" "$code" "200"
done
has "security header" "$(curl -s -D - -o /dev/null -H "Host: $WEB.localhost" "$GW/")" "x-content-type-options: nosniff"
has "asset stamped" "$(curl -s -H "Host: $WEB.localhost" "$GW/")" 'app.js?v='

# The website's own uploader: authorize a non-controller and check it can sync but not install code
icp identity new uploader --storage plaintext >/dev/null 2>&1 || true
UP=$(icp identity principal --identity uploader)
icp canister call website authorize "(principal \"$UP\")" >/dev/null
echo "<!-- sync test $$ -->" >> dist/index.html
icp sync website --identity uploader 2>&1 | tail -5
has "uploader's sync is live" "$(curl -s -H "Host: $WEB.localhost" "$GW/")" "sync test $$"
has "uploader can't install code" "$(icp canister install website --mode upgrade --identity uploader --yes 2>&1 | tail -3)" "not allowed\|rejected\|rror"
has "uploader can't change the record" "$(icp canister call record setWriter "(principal \"$UP\")" --identity uploader 2>&1)" "only a controller"

echo "== $pass passed, $fail failed"
icp network stop || true
[ "$fail" -eq 0 ]
