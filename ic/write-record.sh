#!/bin/bash
# Add tonight's forecast for tomorrow to the Internet Computer record. Safe to re-run: a day that is already
# recorded is left as it is (the record can't be changed anyway).
set -uo pipefail
cd "$(dirname "$0")"
[ -f .icp/data/mappings/ic.ids.json ] || { echo "No mainnet canisters yet (ic/.icp/data/mappings/ic.ids.json); skipping."; exit 0; }
python3 forecast_record.py --candid "$RUNNER_TEMP/record-args" > /dev/null
rc=$?
[ $rc -eq 3 ] && { echo "No evening forecast for tomorrow yet; nothing to record."; exit 0; }
[ $rc -ne 0 ] && exit $rc
out=$(icp canister call record add --args-file "$RUNNER_TEMP/record-args" -e ic --identity ci 2>&1)
echo "$out"
echo "$out" | grep -q "ok" && { echo "Recorded on the Internet Computer."; exit 0; }
echo "$out" | grep -q "already recorded" && { echo "Already recorded earlier this evening."; exit 0; }
echo "::error::The forecast record refused tonight's forecast: $out"
exit 1
