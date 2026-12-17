"""Sea for fishermen test. Rules: experiments/sea_test/RULES.md (fixed before any truth data).
Run by .github/workflows/experiment_sea.yml. Writes reports/experiments/sea_test.json and site/data/sea_test.json."""
import json, random, sys, time, urllib.parse, urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
START, END = "2025-11-15", "2026-12-10"
COAST = [["Kalpitiya", 8.23, 79.62], ["Chilaw", 7.58, 79.70], ["Negombo", 7.21, 79.74], ["Colombo", 6.93, 79.75],
         ["Beruwala", 6.47, 79.88], ["Galle", 5.95, 80.20], ["Matara", 5.87, 80.55], ["Hambantota", 6.05, 81.15],
         ["Arugam Bay", 6.84, 81.93], ["Batticaloa", 7.72, 81.82], ["Trincomalee", 8.58, 81.33], ["Mullaitivu", 9.27, 80.95],
         ["Point Pedro", 9.87, 80.25], ["Mannar", 8.98, 79.80]]   # same as site/assets/island.js


def get(base, **p):
    url = base + "?" + urllib.parse.urlencode(p)
    for i in range(5):
        try:
            return json.loads(urllib.request.urlopen(url, timeout=120).read())
        except Exception as e:
            print("retry", base, e, file=sys.stderr); time.sleep(15 * (i + 1))
    raise RuntimeError(url)


def daily_max(h, key, need=20):
    by = defaultdict(list)
    for t, v in zip(h["time"], h.get(key, [])):
        if v is not None: by[t[:10]].append(v)
    return {d: max(v) for d, v in by.items() if len(v) >= need}


def level(wave, gust):
    if wave >= 2.5 or gust >= 60: return 2
    if wave >= 1.5 or gust >= 50: return 1
    return 0


def prev(d, k):
    import datetime as dt
    return (dt.date.fromisoformat(d) - dt.timedelta(days=k)).isoformat()


def boot(days, stat, n=2000, seed=1):
    rnd = random.Random(seed); keys = list(days); out = []
    for _ in range(n):
        sample = [days[rnd.choice(keys)] for _ in keys]
        out.append(stat([x for s in sample for x in s]))
    out.sort(); return out[int(0.025 * n)], out[int(0.975 * n)]


def main():
    rows = []   # (date, point, lead, fc_wave, fc_gust, tr_wave, tr_gust, pers_wave, pers_gust)
    for name, la, lo in COAST:
        tz = dict(latitude=la, longitude=lo, timezone="Asia/Colombo")
        fw = get("https://marine-api.open-meteo.com/v1/marine", **tz, start_date=START, end_date=END,
                 hourly="wave_height_previous_day1,wave_height_previous_day2")["hourly"]
        fg = get("https://previous-runs-api.open-meteo.com/v1/forecast", **tz, start_date=START, end_date=END,
                 hourly="wind_gusts_10m_previous_day1,wind_gusts_10m_previous_day2")["hourly"]
        tw = get("https://marine-api.open-meteo.com/v1/marine", **tz, start_date="2025-11-10", end_date=END,
                 hourly="wave_height", models="era5_ocean")["hourly"]
        tg = get("https://archive-api.open-meteo.com/v1/archive", **tz, start_date="2025-11-10", end_date=END,
                 hourly="wind_gusts_10m")["hourly"]
        TW, TG = daily_max(tw, "wave_height"), daily_max(tg, "wind_gusts_10m")
        for lead in (1, 2):
            FW, FG = daily_max(fw, f"wave_height_previous_day{lead}"), daily_max(fg, f"wind_gusts_10m_previous_day{lead}")
            for d in FW:
                if d in FG and d in TW and d in TG and prev(d, lead) in TW and prev(d, lead) in TG:
                    rows.append((d, name, lead, FW[d], FG[d], TW[d], TG[d], TW[prev(d, lead)], TG[prev(d, lead)]))
        print(name, "rows so far", len(rows), file=sys.stderr)

    rep = {"rules": "experiments/sea_test/RULES.md", "period": [START, END], "points": len(COAST), "leads": {}}
    for lead in (1, 2):
        R = [r for r in rows if r[2] == lead]
        by_day = defaultdict(list)
        for r in R: by_day[r[0]].append(r)
        mae = lambda rs, i: sum(abs(r[i] - r[5]) for r in rs) / len(rs)
        d_mae = lambda rs: mae(rs, 3) - mae(rs, 7)
        lo, hi = boot(by_day, d_mae)
        errs = sorted(abs(r[3] - r[5]) for r in R)
        t1 = {"n": len(R), "days": len(by_day), "mae_forecast_m": round(mae(R, 3), 3), "mae_persistence_m": round(mae(R, 7), 3),
              "difference": [round(d_mae(R), 3), round(lo, 3), round(hi, 3)], "median_abs_error_m": round(errs[len(errs) // 2], 2),
              "p90_abs_error_m": round(errs[int(0.9 * len(errs))], 2), "passes": hi < 0}

        def cont(rs, fi, gi):
            h = m = f = 0
            for r in rs:
                o = level(r[5], r[6]) >= 1; p = level(r[fi], r[gi]) >= 1
                h += o and p; m += o and not p; f += p and not o
            return h, m, f
        csi = lambda c: c[0] / (c[0] + c[1] + c[2]) if sum(c) else 0.0
        d_csi = lambda rs: csi(cont(rs, 3, 4)) - csi(cont(rs, 7, 8))
        lo2, hi2 = boot(by_day, d_csi)
        cf, cp = cont(R, 3, 4), cont(R, 7, 8)
        pod = cf[0] / (cf[0] + cf[1]) if cf[0] + cf[1] else None
        far = cf[2] / (cf[0] + cf[2]) if cf[0] + cf[2] else None
        t2 = {"rough_truth": cf[0] + cf[1], "hits": cf[0], "misses": cf[1], "false_alarms": cf[2],
              "hit_rate": round(pod, 3) if pod is not None else None, "false_alarm_share": round(far, 3) if far is not None else None,
              "csi_forecast": round(csi(cf), 3), "csi_persistence": round(csi(cp), 3),
              "difference": [round(d_csi(R), 3), round(lo2, 3), round(hi2, 3)],
              "passes": lo2 > 0 and pod is not None and pod >= 0.7}
        dg = [0, 0, 0]
        for r in R:
            o = level(r[5], r[6]) == 2; p = level(r[3], r[4]) == 2
            dg[0] += o and p; dg[1] += o and not p; dg[2] += p and not o
        rep["leads"][str(lead)] = {"wave_height": t1, "rough_warnings": t2, "dont_go_out": {"hits": dg[0], "misses": dg[1], "false_alarms": dg[2]}}
    p1 = all(rep["leads"][k]["wave_height"]["passes"] for k in ("1", "2"))
    p2 = all(rep["leads"][k]["rough_warnings"]["passes"] for k in ("1", "2"))
    rep["verdict"] = {"wave_height": p1, "rough_warnings": p2, "card_passes": p1 and p2}
    for dst in (ROOT / "reports/experiments/sea_test.json", ROOT / "site/data/sea_test.json"):
        dst.parent.mkdir(parents=True, exist_ok=True); dst.write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
