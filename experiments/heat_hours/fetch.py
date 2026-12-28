"""Heat by the hour, data only (rules: RULES.md here). No scoring: prints how much data there is, never how good a forecast was.

- Measured: airport reports (METAR) from the Iowa Environmental Mesonet archive, temperature and dew point (deg C),
  the report nearest each whole UTC hour (within 30 minutes; the earlier one if two are equally near).
- Forecast: temperature and dew point about a day ahead (Open-Meteo Previous Runs, previous_day1): ECMWF IFS, GFS, ICON.
  If a model has no archived dew point, it is worked out from its relative humidity (Magnus formula).
Standard library only. Writes data/measured.csv.gz and data/forecast.csv.gz.
"""
import csv, gzip, io, json, math, sys, time, urllib.parse, urllib.request
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

OUT = Path(__file__).resolve().parent / "data"
UA = {"User-Agent": "Sri Lanka Weather Lab research (github.com/X-355/lanka-weather)"}
START, END = "2024-01-01", "2026-12-27"
STATIONS = {"VCBI": "Katunayake", "VCCC": "Ratmalana", "VCRI": "Mattala", "VCCJ": "Jaffna", "VCCT": "Trincomalee", "VCCB": "Batticaloa"}
MODELS = {"ecmwf": "ecmwf_ifs025", "gfs": "gfs_seamless", "icon": "icon_seamless"}


def get(url, tries=5):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            print(f"  retry {i + 1}: {e}", file=sys.stderr)
            time.sleep(15 * (i + 1))
    raise RuntimeError(url[:120])


def measured():
    rows, where = [], {}
    for st, name in STATIONS.items():
        best = {}
        for y in (2024, 2025, 2026):
            q = [("station", st), ("data", "tmpc"), ("data", "dwpc"), ("year1", y), ("month1", 1), ("day1", 1), ("year2", y + 1), ("month2", 1),
                 ("day2", 1), ("tz", "Etc/UTC"), ("format", "onlycomma"), ("latlon", "yes"), ("elev", "no"), ("missing", "M"), ("trace", "T"),
                 ("direct", "no"), ("report_type", 3), ("report_type", 4)]
            n = 0
            for r in csv.DictReader(io.StringIO(get("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?" + urllib.parse.urlencode(q)))):
                try:
                    t, T, D = datetime.strptime(r["valid"], "%Y-%m-%d %H:%M"), float(r["tmpc"]), float(r["dwpc"])
                    where[st] = (float(r["lat"]), float(r["lon"]))
                except (ValueError, KeyError, TypeError):
                    continue
                # not physically possible here: dropped as reporting errors
                if not (5 <= T <= 48 and -10 <= D <= 33 and D <= T + 0.5):
                    continue
                n += 1
                h = (t + timedelta(minutes=30)).replace(minute=0)
                gap = abs((t - h).total_seconds())
                if gap <= 1800 and (h not in best or (gap, t) < best[h][:2]):
                    best[h] = (gap, t, T, D)
            print(f"{st} {name} {y}: {n} usable reports")
            time.sleep(4)
        rows += [(st, h.strftime("%Y-%m-%dT%H:00"), v[2], v[3]) for h, v in sorted(best.items())]
    return rows, where


def dew(T, rh):
    g = math.log(max(rh, 1) / 100) + 17.625 * T / (243.04 + T)
    return 243.04 * g / (17.625 - g)


def forecast(where):
    out = {}
    for st, (lat, lon) in where.items():
        for m, api in MODELS.items():
            for y in (2024, 2025, 2026):
                v = ["temperature_2m_previous_day1", "dew_point_2m_previous_day1", "relative_humidity_2m_previous_day1"]
                q = dict(latitude=lat, longitude=lon, hourly=",".join(v), models=api, start_date=f"{y}-01-01", end_date=min(f"{y}-12-31", END), timezone="GMT")
                h = json.loads(get("https://previous-runs-api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(q)))["hourly"]
                T, D, R = (h.get(x) or [None] * len(h["time"]) for x in v)
                n = 0
                for t, a, d, r in zip(h["time"], T, D, R):
                    if a is None or (d is None and r is None):
                        continue
                    out.setdefault((st, t), {})[m] = (a, d if d is not None else round(dew(a, r), 2))
                    n += 1
                print(f"{st} {m} {y}: {n} hours, dew point {'archived' if any(x is not None for x in D) else 'from humidity'}")
                time.sleep(2)
    return out


def save(name, head, rows):
    OUT.mkdir(exist_ok=True)
    with open(OUT / name, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb", mtime=0) as z, io.TextIOWrapper(z, "utf-8", newline="") as f:
        w = csv.writer(f); w.writerow(head); w.writerows(rows)


m, where = measured()
save("measured.csv.gz", ["station", "utc", "t", "td"], m)
print("measured hours kept:", Counter((r[0], r[1][:4]) for r in m))
f = forecast(where)
save("forecast.csv.gz", ["station", "utc"] + [f"{k}_{x}" for k in MODELS for x in ("t", "td")],
     [[*k] + [x for md in MODELS for x in v.get(md, ("", ""))] for k, v in sorted(f.items())])
(OUT / "stations.json").write_text(json.dumps({s: dict(name=STATIONS[s], lat=w[0], lon=w[1]) for s, w in where.items()}, indent=1))
