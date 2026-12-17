"""Sea card fix, step 1: download and SAVE the day-by-day data (no scoring here).

For the 14 coastal points of the sea card: each Sri Lanka day's highest wave height and strongest gust, as forecast
1 and 2 days ahead (Open-Meteo archived earlier runs: the card's default source, plus each wave model on its own where
the archive has it), and the ERA5 reconstruction used as truth in experiments/sea_test. Goes back as far as the
archive allows (its earlier-run wave forecasts begin about 17 Nov 2025), so a fix can be tuned on older months and tested on others.

Writes experiments/sea_fix/data/sea_daily.csv.gz and a coverage note. Run by .github/workflows/experiment_sea_fix.yml.
"""
import csv, gzip, json, sys, time, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "experiments/sea_fix/data"
START, END = "2025-11-01", "2026-12-15"   # the archive's earlier-run forecasts begin about 17 Nov 2025 (checked 17 Dec)
COAST = [["Kalpitiya", 8.23, 79.62], ["Chilaw", 7.58, 79.70], ["Negombo", 7.21, 79.74], ["Colombo", 6.93, 79.75],
         ["Beruwala", 6.47, 79.88], ["Galle", 5.95, 80.20], ["Matara", 5.87, 80.55], ["Hambantota", 6.05, 81.15],
         ["Arugam Bay", 6.84, 81.93], ["Batticaloa", 7.72, 81.82], ["Trincomalee", 8.58, 81.33], ["Mullaitivu", 9.27, 80.95],
         ["Point Pedro", 9.87, 80.25], ["Mannar", 8.98, 79.80]]   # same as site/assets/island.js
WAVE_MODELS = ["default", "ecmwf_wam025", "meteofrance_wave", "ncep_gfswave025"]


def get(base, **p):
    url = base + "?" + urllib.parse.urlencode(p)
    last = None
    for i in range(4):
        try:
            return json.loads(urllib.request.urlopen(url, timeout=180).read())
        except urllib.error.HTTPError as e:
            if e.code == 400:   # the archive doesn't have this model/variable: not worth retrying
                print("not available:", url[:160], e.read()[:200], file=sys.stderr); return None
            last = e
        except Exception as e:
            last = e
        print("retry", i + 1, base, last, file=sys.stderr); time.sleep(20 * (i + 1))
    print("gave up:", url[:160], last, file=sys.stderr); return None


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


def series(base, key_list, **p):
    """Daily maxima per key over the whole period, fetched in 6-month pieces."""
    out = {k: {} for k in key_list}
    for a, b in chunks(START, END):
        j = get(base, **p, start_date=a, end_date=b, hourly=",".join(key_list))
        if not j or "hourly" not in j: continue
        for k in key_list: out[k].update(daily_max(j["hourly"], k))
        time.sleep(1)
    return out


def main():
    import os
    OUT.mkdir(parents=True, exist_ok=True)
    only = os.environ.get("SEA_POINT")   # one point per parallel job (the workflow's matrix); unset = all points
    coast = [c for c in COAST if c[0] == only] if only else COAST
    cols = ["date", "point", "truth_wave", "truth_gust"]
    for m in WAVE_MODELS: cols += [f"wave_{m}_d1", f"wave_{m}_d2"]
    cols += ["gust_d1", "gust_d2"]
    rows, cover = [], {}
    for name, la, lo in coast:
        tz = dict(latitude=la, longitude=lo, timezone="Asia/Colombo")
        tw = series("https://marine-api.open-meteo.com/v1/marine", ["wave_height"], **tz, models="era5_ocean")["wave_height"]
        tg = series("https://archive-api.open-meteo.com/v1/archive", ["wind_gusts_10m"], **tz)["wind_gusts_10m"]
        fw = {}
        for m in WAVE_MODELS:
            extra = {} if m == "default" else {"models": m}
            s = series("https://marine-api.open-meteo.com/v1/marine", ["wave_height_previous_day1", "wave_height_previous_day2"], **tz, **extra)
            fw[m] = (s["wave_height_previous_day1"], s["wave_height_previous_day2"])
        g = series("https://previous-runs-api.open-meteo.com/v1/forecast", ["wind_gusts_10m_previous_day1", "wind_gusts_10m_previous_day2"], **tz)
        days = sorted(set(tw) | set(fw["default"][0]))
        for d in days:
            r = [d, name, tw.get(d), tg.get(d)]
            for m in WAVE_MODELS: r += [fw[m][0].get(d), fw[m][1].get(d)]
            r += [g["wind_gusts_10m_previous_day1"].get(d), g["wind_gusts_10m_previous_day2"].get(d)]
            rows.append(r)
        cover[name] = {"truth_wave": [min(tw), max(tw)] if tw else None,
                       **{f"wave_{m}_d1": ([min(fw[m][0]), max(fw[m][0]), len(fw[m][0])] if fw[m][0] else None) for m in WAVE_MODELS},
                       "gust_d1": ([min(g["wind_gusts_10m_previous_day1"]), max(g["wind_gusts_10m_previous_day1"])]
                                   if g["wind_gusts_10m_previous_day1"] else None)}
        print(name, len(rows), json.dumps(cover[name]), file=sys.stderr)
    tag = "_" + only.replace(" ", "_") if only else ""
    with gzip.open(OUT / f"sea_daily{tag}.csv.gz", "wt", newline="") as f:
        w = csv.writer(f); w.writerow(cols); w.writerows(rows)
    (OUT / f"coverage{tag}.json").write_text(json.dumps({"period_asked": [START, END], "points": cover}, indent=1))
    print(json.dumps(cover, indent=1))


def combine():
    """Join the per-point files from the parallel jobs into sea_daily.csv.gz and coverage.json."""
    parts = sorted(OUT.glob("sea_daily_*.csv.gz")); header, rows, cover = None, [], {}
    for p in parts:
        with gzip.open(p, "rt") as f:
            r = list(csv.reader(f)); header = r[0]; rows += r[1:]
    for p in sorted(OUT.glob("coverage_*.json")):
        cover.update(json.loads(p.read_text())["points"])
    with gzip.open(OUT / "sea_daily.csv.gz", "wt", newline="") as f:
        w = csv.writer(f); w.writerow(header); w.writerows(rows)
    (OUT / "coverage.json").write_text(json.dumps({"period_asked": [START, END], "points": cover}, indent=1))
    for p in parts + sorted(OUT.glob("coverage_*.json")): p.unlink()
    print("combined", len(parts), "points,", len(rows), "rows")


if __name__ == "__main__":
    combine() if sys.argv[1:] == ["combine"] else main()
