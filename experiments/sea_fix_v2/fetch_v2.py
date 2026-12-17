"""Sea card fix v2: download extra day-by-day data (rules: experiments/sea_fix_v2/RULES.md). No scoring here.
Per coast point and Sri Lanka day (daily maximum): gust forecasts 1 and 2 days ahead (previous-runs archive), the model's
own gust for today (historical-forecast archive), ERA5 gusts, and the model's own wave height for today (marine)."""
import csv, gzip, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "experiments/sea_fix_v2/data"
COAST = [["Kalpitiya", 8.23, 79.62], ["Chilaw", 7.58, 79.70], ["Negombo", 7.21, 79.74], ["Colombo", 6.93, 79.75],
         ["Beruwala", 6.47, 79.88], ["Galle", 5.95, 80.20], ["Matara", 5.87, 80.55], ["Hambantota", 6.05, 81.15],
         ["Arugam Bay", 6.84, 81.93], ["Batticaloa", 7.72, 81.82], ["Trincomalee", 8.58, 81.33], ["Mullaitivu", 9.27, 80.95],
         ["Point Pedro", 9.87, 80.25], ["Mannar", 8.98, 79.80]]   # same as site/assets/island.js


def get(base, **p):
    url = base + "?" + urllib.parse.urlencode(p)
    for i in range(6):
        try:
            return json.loads(urllib.request.urlopen(url, timeout=180).read())
        except urllib.error.HTTPError as e:
            body = e.read()[:200]
            if e.code == 400: print("not available:", url[:150], body, file=sys.stderr); return None
            print("http", e.code, body, file=sys.stderr)
        except Exception as e:
            print("err", e, file=sys.stderr)
        time.sleep(15 * (i + 1))
    print("gave up:", url[:150], file=sys.stderr); return None


def daily_max(h, key, need=20):
    by = defaultdict(list)
    for t, v in zip(h.get("time", []), h.get(key, []) or []):
        if v is not None: by[t[:10]].append(v)
    return {d: max(v) for d, v in by.items() if len(v) >= need}


def chunks(a, b, months=6):
    import datetime as dt
    s = dt.date.fromisoformat(a); e = dt.date.fromisoformat(b)
    while s <= e:
        m = s.month - 1 + months; n = dt.date(s.year + m // 12, m % 12 + 1, 1) - dt.timedelta(days=1)
        yield s.isoformat(), min(n, e).isoformat(); s = n + dt.timedelta(days=1)


def series(base, keys, a, b, **p):
    out = {k: {} for k in keys}
    for x, y in chunks(a, b):
        j = get(base, **p, start_date=x, end_date=y, hourly=",".join(keys))
        if j and "hourly" in j:
            for k in keys: out[k].update(daily_max(j["hourly"], k))
        time.sleep(2)
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    only = os.environ.get("SEA_POINT")
    coast = [c for c in COAST if c[0] == only] if only else COAST
    rows, cover = [], {}
    for name, la, lo in coast:
        tz = dict(latitude=la, longitude=lo, timezone="Asia/Colombo")
        g = series("https://previous-runs-api.open-meteo.com/v1/forecast", ["wind_gusts_10m_previous_day1", "wind_gusts_10m_previous_day2"],
                   "2024-01-01", "2026-12-15", **tz)
        gt = series("https://historical-forecast-api.open-meteo.com/v1/forecast", ["wind_gusts_10m"], "2024-01-01", "2026-12-15", **tz)["wind_gusts_10m"]
        te = series("https://archive-api.open-meteo.com/v1/archive", ["wind_gusts_10m"], "2024-01-01", "2026-12-15", **tz)["wind_gusts_10m"]
        wt = series("https://marine-api.open-meteo.com/v1/marine", ["wave_height"], "2025-11-01", "2026-12-15", **tz)["wave_height"]
        g1, g2 = g["wind_gusts_10m_previous_day1"], g["wind_gusts_10m_previous_day2"]
        for d in sorted(set(te) | set(g1) | set(gt)):
            rows.append([d, name, te.get(d), g1.get(d), g2.get(d), gt.get(d), wt.get(d)])
        span = lambda s: [min(s), max(s), len(s)] if s else None
        cover[name] = {"era5_gust": span(te), "gust_d1": span(g1), "gust_d2": span(g2), "gust_today": span(gt), "wave_today": span(wt)}
        print(name, json.dumps(cover[name]), file=sys.stderr)
    tag = "_" + only.replace(" ", "_") if only else ""
    with gzip.open(OUT / f"v2_daily{tag}.csv.gz", "wt", newline="") as f:
        w = csv.writer(f); w.writerow(["date", "point", "era5_gust", "gust_d1", "gust_d2", "gust_today", "wave_today"]); w.writerows(rows)
    (OUT / f"coverage{tag}.json").write_text(json.dumps(cover, indent=1))
    print(json.dumps(cover, indent=1))


def combine():
    parts = sorted(OUT.glob("v2_daily_*.csv.gz")); header, rows, cover = None, [], {}
    for p in parts:
        with gzip.open(p, "rt") as f:
            r = list(csv.reader(f)); header = r[0]; rows += r[1:]
    for p in sorted(OUT.glob("coverage_*.json")): cover.update(json.loads(p.read_text()))
    with gzip.open(OUT / "v2_daily.csv.gz", "wt", newline="") as f:
        w = csv.writer(f); w.writerow(header); w.writerows(rows)
    (OUT / "coverage.json").write_text(json.dumps(cover, indent=1))
    for p in parts + sorted(OUT.glob("coverage_*.json")): p.unlink()
    print("combined", len(parts), "points,", len(rows), "rows")


if __name__ == "__main__":
    combine() if sys.argv[1:] == ["combine"] else main()
