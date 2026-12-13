"""Save the Cricket tab's Dambulla day-game numbers (same method as site/assets/cricket.js) to forecasts.jsonl.
Window: rain stamped 11:00..18:00 Sri Lanka time, i.e. falling 10:00-18:00 (Open-Meteo stamps each hour's rain at its end). Run by .github/workflows/cricket_spotcheck.yml."""
import json, sys, urllib.request, urllib.parse, datetime as dt
from pathlib import Path

KIND = sys.argv[1] if len(sys.argv) > 1 else "manual"
DAYS = ["2026-12-15", "2026-12-18", "2026-12-20"]
url = "https://ensemble-api.open-meteo.com/v1/ensemble?" + urllib.parse.urlencode(dict(
    latitude=7.8573, longitude=80.6513, timezone="Asia/Colombo", forecast_days=8,
    models="ecmwf_ifs025", hourly="precipitation"))
h = json.load(urllib.request.urlopen(url, timeout=60))["hourly"]
members = [k for k in h if k.startswith("precipitation")]
out = {}
for d in DAYS:
    ix = [i for i, t in enumerate(h["time"]) if t[:10] == d and 10 < int(t[11:13]) <= 18]
    if not ix:
        continue
    sums = [sum(h[m][i] or 0 for i in ix) for m in members]
    n = len(sums)
    out[d] = {"p1": round(sum(s >= 1 for s in sums) / n, 3), "p10": round(sum(s >= 10 for s in sums) / n, 3),
              "mean_mm": round(sum(sums) / n, 1)}
row = {"saved_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "kind": KIND,
       "ground": "Rangiri Dambulla", "window": "10:00-17:30 (rain 10:00-18:00, hour-end stamps)", "members": len(members),
       "source": "ECMWF IFS 0.25 ensemble (51 runs) via Open-Meteo, fetched by GitHub Actions", "forecasts": out}
p = Path(__file__).with_name("forecasts.jsonl")
with p.open("a") as f:
    f.write(json.dumps(row) + "\n")
print(json.dumps(row))
