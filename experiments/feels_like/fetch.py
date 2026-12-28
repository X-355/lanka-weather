"""The site's "feels like" as it was forecast, for four airports (RULES.md here). Data only, no comparing."""
import csv, gzip, io, json, time, urllib.parse, urllib.request
from pathlib import Path
HERE = Path(__file__).resolve().parent
S = json.loads((HERE.parent / "heat_hours/data/stations.json").read_text())
V = ["apparent_temperature", "temperature_2m", "dew_point_2m"]
rows = []
for st, w in S.items():
    for a, b in (("2025-01-01", "2025-12-31"), ("2026-01-01", "2026-12-27")):
        q = urllib.parse.urlencode(dict(latitude=w["lat"], longitude=w["lon"], hourly=",".join(V), start_date=a, end_date=b, timezone="GMT"))
        for i in range(8):
            try:
                with urllib.request.urlopen("https://historical-forecast-api.open-meteo.com/v1/forecast?" + q, timeout=45) as r:
                    h = json.load(r)["hourly"]
                break
            except Exception as e:  # noqa: BLE001
                print("retry", e); time.sleep(6 * (i + 1))
        else:
            raise SystemExit("failed")
        rows += [(st, t, *v) for t, *v in zip(h["time"], *(h[x] for x in V)) if None not in v and 2 <= int(t[11:13]) <= 12]
        print(st, a[:4], len(h["time"]), "hours")
(HERE / "data").mkdir(exist_ok=True)
with open(HERE / "data/site.csv.gz", "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as z, io.TextIOWrapper(z, "utf-8", newline="") as f:
    c = csv.writer(f); c.writerow(["station", "utc", "feels", "t", "td"]); c.writerows(rows)
