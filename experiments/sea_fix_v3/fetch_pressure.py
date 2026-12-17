"""Sea card fix v3, step 1: Bay of Bengal pressure (no scoring). Daily mean sea-level pressure, as it was (ERA5) and as
forecast 1 and 2 days ahead (Open-Meteo previous-runs archive, default models), at Sri Lanka and points in the Bay."""
import csv, gzip, json, sys, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "experiments/sea_fix_v3/data"
PTS = [["Sri Lanka (Colombo)", 6.9, 79.8], ["Sri Lanka (Trincomalee)", 8.6, 81.2], ["SW Bay", 10.0, 85.0],
       ["Central Bay", 15.0, 88.0], ["North Bay", 19.0, 89.0], ["Arabian Sea off Kerala", 10.0, 72.0], ["South of Sri Lanka", 3.0, 81.0]]


def get(base, **p):
    url = base + "?" + urllib.parse.urlencode(p)
    for i in range(6):
        try: return json.loads(urllib.request.urlopen(url, timeout=180).read())
        except urllib.error.HTTPError as e:
            b = e.read()[:200]
            if e.code == 400: print("not available", url[:140], b, file=sys.stderr); return None
            print("http", e.code, b, file=sys.stderr)
        except Exception as e: print("err", e, file=sys.stderr)
        time.sleep(15 * (i + 1))
    return None


def chunks(a, b, months=6):
    import datetime as dt
    s = dt.date.fromisoformat(a); e = dt.date.fromisoformat(b)
    while s <= e:
        m = s.month - 1 + months; n = dt.date(s.year + m // 12, m % 12 + 1, 1) - dt.timedelta(days=1)
        yield s.isoformat(), min(n, e).isoformat(); s = n + dt.timedelta(days=1)


def daily_mean(h, key, need=20):
    by = defaultdict(list)
    for t, v in zip(h.get("time", []), h.get(key, []) or []):
        if v is not None: by[t[:10]].append(v)
    return {d: round(sum(v) / len(v), 2) for d, v in by.items() if len(v) >= need}


def series(base, keys, **p):
    out = {k: {} for k in keys}
    for a, b in chunks("2024-01-01", "2026-12-15"):
        j = get(base, **p, start_date=a, end_date=b, hourly=",".join(keys))
        if j and "hourly" in j:
            for k in keys: out[k].update(daily_mean(j["hourly"], k))
        time.sleep(2)
    return out


def main():
    import os
    OUT.mkdir(parents=True, exist_ok=True); rows = []; cover = {}
    pts = [p for p in PTS if p[0] in ("Sri Lanka (Colombo)", "Central Bay")] if os.environ.get("ONLY_GRADIENT") else PTS
    for name, la, lo in pts:
        tz = dict(latitude=la, longitude=lo, timezone="Asia/Colombo")
        e = series("https://archive-api.open-meteo.com/v1/archive", ["pressure_msl"], **tz)["pressure_msl"]
        f = series("https://previous-runs-api.open-meteo.com/v1/forecast", ["pressure_msl_previous_day1", "pressure_msl_previous_day2"], **tz)
        f1, f2 = f["pressure_msl_previous_day1"], f["pressure_msl_previous_day2"]
        for d in sorted(set(e) | set(f1)): rows.append([d, name, e.get(d), f1.get(d), f2.get(d)])
        cover[name] = {k: ([min(v), max(v), len(v)] if v else None) for k, v in [("era5", e), ("fc_d1", f1), ("fc_d2", f2)]}
        print(name, cover[name], file=sys.stderr)
    tag = "_gradient" if os.environ.get("ONLY_GRADIENT") else ""
    with gzip.open(OUT / f"pressure_daily{tag}.csv.gz", "wt", newline="") as fh:
        w = csv.writer(fh); w.writerow(["date", "point", "era5_mslp", "fc_mslp_d1", "fc_mslp_d2"]); w.writerows(rows)
    (OUT / f"coverage{tag}.json").write_text(json.dumps(cover, indent=1)); print(json.dumps(cover, indent=1))


if __name__ == "__main__":
    main()
