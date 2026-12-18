"""Sea card fix v4: the jet index (daily mean 850 hPa wind speed at 6.0 N, 77.0 E), day-ahead (previous-runs archive)
and the model's own value for today (historical-forecast archive). No scoring. Rules: experiments/sea_fix_v4/RULES.md."""
import csv, gzip, json, sys, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / "experiments/sea_fix_v4/data"
LAT, LON = 6.0, 77.0


def get(base, **p):
    url = base + "?" + urllib.parse.urlencode(p)
    for i in range(6):
        try: return json.loads(urllib.request.urlopen(url, timeout=180).read())
        except urllib.error.HTTPError as e:
            b = e.read()[:300]
            if e.code == 400: print("not available", url[:160], b, file=sys.stderr); return None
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


def series(base, keys):
    out = {k: {} for k in keys}
    for a, b in chunks("2024-01-01", "2026-01-31"):
        j = get(base, latitude=LAT, longitude=LON, timezone="Asia/Colombo", start_date=a, end_date=b, hourly=",".join(keys))
        if j and "hourly" in j:
            for k in keys:
                by = defaultdict(list)
                for t, v in zip(j["hourly"]["time"], j["hourly"].get(k) or []):
                    if v is not None: by[t[:10]].append(v)
                out[k].update({d: round(sum(v) / len(v), 1) for d, v in by.items() if len(v) >= 20})
        time.sleep(2)
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    f = series("https://previous-runs-api.open-meteo.com/v1/forecast", ["wind_speed_850hPa_previous_day1", "wind_speed_850hPa_previous_day2"])
    t = series("https://historical-forecast-api.open-meteo.com/v1/forecast", ["wind_speed_850hPa"])["wind_speed_850hPa"]
    d1, d2 = f["wind_speed_850hPa_previous_day1"], f["wind_speed_850hPa_previous_day2"]
    days = sorted(set(d1) | set(d2) | set(t))
    with gzip.open(OUT / "jet_daily.csv.gz", "wt", newline="") as fh:
        w = csv.writer(fh); w.writerow(["date", "jet_d1", "jet_d2", "jet_today"])
        w.writerows([[d, d1.get(d), d2.get(d), t.get(d)] for d in days])
    span = lambda s: [min(s), max(s), len(s)] if s else None
    cov = {"jet_d1": span(d1), "jet_d2": span(d2), "jet_today": span(t)}
    (OUT / "coverage.json").write_text(json.dumps(cov, indent=1)); print(json.dumps(cov, indent=1))


if __name__ == "__main__":
    main()
