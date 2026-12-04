"""The forecast record entry for one day: the scored evening forecast for every district, as compact JSON.

    python ic/forecast_record.py              # tomorrow (Sri Lanka time): prints the JSON
    python ic/forecast_record.py --candid F   # also writes the Candid call arguments ("day", "json") to file F

Values are copied from predictions/ledger.csv exactly as written there. Exits 3 if there is no evening forecast
for that day yet (nothing to record).
"""
import csv
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

LEDGER = Path(__file__).resolve().parents[1] / "predictions" / "ledger.csv"
FIELDS = ["p_rain", "p_heavy", "p_10", "p_25", "method"]


def entry(day: str) -> dict | None:
    rows = [r for r in csv.DictReader(LEDGER.open()) if r["target_date"] == day and r["issue_slot"] == "evening"]
    if not rows:
        return None
    first = {}
    for r in rows:   # the scored forecast is the first one issued in the evening slot
        if r["town"] not in first or r["issued_at"] < first[r["town"]]["issued_at"]:
            first[r["town"]] = r
    rs = sorted(first.values(), key=lambda r: r["town"])
    return {"target_date": day, "issued_at": min(r["issued_at"] for r in rs), "model_version": rs[0]["model_version"],
            "districts": [{"town": r["town"], **{f: r[f] for f in FIELDS if r.get(f)}} for r in rs]}


if __name__ == "__main__":
    day = (datetime.now(timezone(timedelta(hours=5, minutes=30))) + timedelta(days=1)).date().isoformat()
    e = entry(day)
    if e is None:
        print(f"no evening forecast for {day} in the ledger", file=sys.stderr)
        sys.exit(3)
    text = json.dumps(e, separators=(",", ":"), sort_keys=True)
    print(text)
    if "--candid" in sys.argv:
        esc = text.replace("\\", "\\\\").replace('"', '\\"')
        Path(sys.argv[sys.argv.index("--candid") + 1]).write_text(f'("{day}", "{esc}")')
