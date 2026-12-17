"""Where's good this week test. Rules: experiments/good_days_test/RULES.md (fixed before any truth data).
Writes reports/experiments/good_days_test.json and site/data/good_days_test.json."""
import datetime as dt, json, random, sys, time, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
START, END = "2024-01-01", "2026-12-10"
PLACES = [("Negombo", 7.21, 79.84), ("Colombo", 6.93, 79.85), ("Bentota", 6.42, 80.00), ("Galle & Unawatuna", 6.03, 80.22),
          ("Mirissa", 5.95, 80.46), ("Tangalle", 6.02, 80.79), ("Arugam Bay", 6.84, 81.83), ("Pasikudah", 7.93, 81.56),
          ("Trincomalee & Nilaveli", 8.65, 81.20), ("Jaffna", 9.66, 80.02), ("Kandy", 7.29, 80.63), ("Nuwara Eliya", 6.97, 80.78),
          ("Ella", 6.87, 81.05), ("Sigiriya & Dambulla", 7.96, 80.76), ("Anuradhapura", 8.31, 80.40), ("Yala", 6.37, 81.52)]


def get(base, **p):
    url = base + "?" + urllib.parse.urlencode(p)
    for i in range(5):
        try:
            return json.loads(urllib.request.urlopen(url, timeout=180).read())
        except Exception as e:
            print("retry", base, e, file=sys.stderr); time.sleep(15 * (i + 1))
    raise RuntimeError(url)


def daily_sum(h, key, need=24):
    by = defaultdict(list)
    for t, v in zip(h["time"], h.get(key, [])):
        if v is not None: by[t[:10]].append(v)
    return {d: sum(v) for d, v in by.items() if len(v) >= need}


def boot(days, stat, n=2000, seed=1):
    rnd = random.Random(seed); keys = list(days); out = []
    for _ in range(n):
        out.append(stat([x for k in (rnd.choice(keys) for _ in keys) for x in days[k]]))
    out.sort(); return out[int(0.025 * n)], out[int(0.975 * n)]


def main():
    rows = []   # (date, place, lead, fc_good, clim_good, true_good)
    for name, la, lo in PLACES:
        tz = dict(latitude=la, longitude=lo, timezone="Asia/Colombo")
        keys = ",".join(f"precipitation_previous_day{k}" for k in range(1, 8))
        fc = {"time": []} | {f"precipitation_previous_day{k}": [] for k in range(1, 8)}
        for a, b in [("2024-01-01", "2024-06-30"), ("2024-07-01", "2024-12-31"), ("2025-01-01", "2025-06-30"),
                     ("2025-07-01", "2025-12-31"), ("2026-01-01", "2026-06-30"), ("2026-07-01", END)]:   # in pieces: big requests time out
            part = get("https://previous-runs-api.open-meteo.com/v1/forecast", **tz, start_date=a, end_date=b, hourly=keys)["hourly"]
            for k in fc: fc[k] += part.get(k, [None] * len(part["time"]))
        era = get("https://archive-api.open-meteo.com/v1/archive", **tz, start_date="2001-01-01", end_date=END, daily="precipitation_sum")["daily"]
        truth = {d: v for d, v in zip(era["time"], era["precipitation_sum"]) if v is not None}
        # calendar: share of good days in 2001-2023 within +-7 days of the same day of year
        doy_good = defaultdict(list)
        for d, v in truth.items():
            if d < "2024-01-01": doy_good[dt.date.fromisoformat(d).timetuple().tm_yday].append(v < 5)
        def clim(d):
            j = dt.date.fromisoformat(d).timetuple().tm_yday; xs = []
            for k in range(-7, 8): xs += doy_good.get((j + k - 1) % 366 + 1, [])
            return sum(xs) / len(xs) >= 0.5
        for lead in range(1, 8):
            F = daily_sum(fc, f"precipitation_previous_day{lead}")
            for d, v in F.items():
                if d in truth and d >= START:
                    rows.append((d, name, lead, v < 5, clim(d), truth[d] < 5))
        print(name, len(rows), "first", min((r[0] for r in rows if r[1] == name), default=None), file=sys.stderr)

    rep = {"rules": "experiments/good_days_test/RULES.md", "places": len(PLACES), "groups": {}}
    for gname, leads in (("1-3", (1, 2, 3)), ("4-7", (4, 5, 6, 7))):
        R = [r for r in rows if r[2] in leads]
        by_day = defaultdict(list)
        for r in R: by_day[r[0]].append(r)
        acc = lambda rs, i: sum(r[i] == r[5] for r in rs) / len(rs)
        diff = lambda rs: acc(rs, 3) - acc(rs, 4)
        lo, hi = boot(by_day, diff)
        called_good = [r for r in R if r[3]]; wet = [r for r in R if not r[5]]
        rep["groups"][gname] = {"n": len(R), "days": len(by_day), "first": min(by_day), "last": max(by_day),
            "right_card": round(acc(R, 3), 3), "right_calendar": round(acc(R, 4), 3),
            "difference": [round(diff(R), 3), round(lo, 3), round(hi, 3)],
            "called_good_really_good": round(sum(r[5] for r in called_good) / len(called_good), 3) if called_good else None,
            "wet_days_caught": round(sum(not r[3] for r in wet) / len(wet), 3) if wet else None,
            "passes": lo > 0}
    rep["verdict"] = {"card_passes_rain": all(g["passes"] for g in rep["groups"].values())}
    for dst in (ROOT / "reports/experiments/good_days_test.json", ROOT / "site/data/good_days_test.json"):
        dst.parent.mkdir(parents=True, exist_ok=True); dst.write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
