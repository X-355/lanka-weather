"""Sea card fix v5: score once, exactly as experiments/sea_fix_v5/RULES.md says (written before the data was downloaded).

Reads experiments/sea_fix_v2/data/v2_daily.csv.gz (forecasts, ERA5 gusts) and this folder's data/stations_daily.csv.gz
and data/mjo.csv; writes reports/experiments/sea_fix_v5.json and prints it.
"""
from __future__ import annotations

import csv
import datetime as dt
import gzip
import json
import math
import random
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "experiments/sea_fix_v2"))
import score_v2 as V2  # noqa: E402  (version 2's exact quantile maps, threshold choice and contingency)

HERE = Path(__file__).resolve().parent
COAST = {"Kalpitiya": (8.23, 79.62), "Chilaw": (7.58, 79.70), "Negombo": (7.21, 79.74), "Colombo": (6.93, 79.75),
         "Beruwala": (6.47, 79.88), "Galle": (5.95, 80.20), "Matara": (5.87, 80.55), "Hambantota": (6.05, 81.15),
         "Arugam Bay": (6.84, 81.93), "Batticaloa": (7.72, 81.82), "Trincomalee": (8.58, 81.33), "Mullaitivu": (9.27, 80.95),
         "Point Pedro": (9.87, 80.25), "Mannar": (8.98, 79.80)}
EAST_NORTH = {"Arugam Bay", "Batticaloa", "Trincomalee", "Mullaitivu", "Point Pedro"}
WEST = {"Kalpitiya", "Chilaw", "Negombo", "Colombo", "Beruwala"}
TESTS = {"A": {"tuning": ("2024-01-19", "2025-05-31"), "test": ("2025-06-01", "2025-09-30")},
         "B": {"tuning": ("2024-01-19", "2025-09-30"), "test": ("2025-10-01", "2026-01-31")}}
SEED, NBOOT = 20261219, 2000


def season(d: str) -> str: return "SW" if 5 <= int(d[5:7]) <= 9 else "NE"


def prev(d, k): return (dt.date.fromisoformat(d) - dt.timedelta(days=k)).isoformat()


def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def num(x):
    try: return float(x)
    except (TypeError, ValueError): return None


def load_stations():
    st, meta = defaultdict(dict), {}
    with gzip.open(HERE / "data/stations_daily.csv.gz", "rt") as f:
        for r in csv.DictReader(f):
            key = (r["source"], r["station"])
            la, lo = num(r["lat"]), num(r["lon"])
            if la is not None and lo is not None: meta[key] = {"name": r["name"], "lat": la, "lon": lo}
            v = num(r["wind_max_kmh"])
            if v is not None: st[key][r["date"]] = v
    return st, meta


def load_mjo():
    p = HERE / "data/mjo.csv"
    if not p.exists(): return {}
    with open(p) as f:
        return {r["date"]: (float(r["rmm1"]), float(r["rmm2"])) for r in csv.DictReader(f)}


def days(lo, hi):
    d0, d1 = dt.date.fromisoformat(lo), dt.date.fromisoformat(hi)
    return [(d0 + dt.timedelta(days=i)).isoformat() for i in range((d1 - d0).days + 1)]


def pick_station(point, st, meta, tun_days):
    """Nearest station within 30 km with a value on >= 70% of the tuning days; METAR preferred over GSOD."""
    best = None
    for key, m in meta.items():
        d = km(COAST[point], (m["lat"], m["lon"]))
        if d > 30: continue
        cov = sum(1 for x in tun_days if x in st[key]) / len(tun_days)
        if cov < 0.70: continue
        rank = (0 if key[0] == "metar" else 1, d)
        if best is None or rank < best[0]: best = (rank, key, round(d, 1), round(cov, 3))
    return None if best is None else {"key": best[1], "km": best[2], "coverage": best[3]}


def boot_ci(by_day, n=NBOOT, seed=SEED):
    rnd = random.Random(seed); keys = list(by_day); out = []
    for _ in range(n):
        s = [x for _ in keys for x in by_day[rnd.choice(keys)]]
        e = [x for x in s if x[0]]
        if e: out.append(sum(1 for x in e if x[1]) / len(e))
    out.sort(); return [round(out[int(0.025 * len(out))], 3), round(out[int(0.975 * len(out)) - 1], 3)] if out else [None, None]


def judged(items):
    c = V2.contingency([(e, w) for _, _, e, w in items])
    by_day = defaultdict(list)
    for d, _, e, w in items: by_day[d].append((e, w))
    ci = boot_ci(by_day)
    c["hit_rate_interval"] = ci
    c["passes"] = bool(c["hit_rate"] is not None and c["hit_rate"] >= 0.70 and ci[0] is not None and ci[0] >= 0.55
                       and c["false_alarm_share"] is not None and c["false_alarm_share"] <= 0.60)
    return c


def by_coast(items):
    return {"east_north": V2.contingency([(e, w) for _, p, e, w in items if p in EAST_NORTH]),
            "west": V2.contingency([(e, w) for _, p, e, w in items if p in WEST])}


def main():
    G = V2.load(V2.V2)
    pts = sorted({p for p, _ in G})
    st, meta = load_stations()
    mjo = load_mjo()
    rep = {"rules": "experiments/sea_fix_v5/RULES.md", "mjo_available": bool(mjo),
           "mjo_period": [min(mjo), max(mjo)] if mjo else None, "tests": {}}

    for T, spec in TESTS.items():
        TL, TH = spec["tuning"]; SL, SH = spec["test"]
        tun = [d for d in days(TL, TH)]
        R = {"tuning": [TL, TH], "test": [SL, SH]}
        # ---- stations per point
        chosen = {}
        for p in pts:
            s = pick_station(p, st, meta, tun)
            if s: chosen[p] = s
        R["stations"] = {p: {"source": c["key"][0], "station": c["key"][1], "name": meta[c["key"]]["name"], "km": c["km"],
                             "tuning_coverage": c["coverage"]} for p, c in chosen.items()}
        R["points_without_station"] = [p for p in pts if p not in chosen]
        if len(chosen) < 4:
            R["verdict"] = "not enough measured data"; rep["tests"][T] = R; continue
        # ---- measured event threshold w per point (as common as ERA5 gust >= 60 on the same tuning days, floor 2%)
        W, meas, rankf = {}, {}, {}
        for p, c in chosen.items():
            sv = st[c["key"]]
            both = [d for d in tun if d in sv and G.get((p, d), {}).get("era5_gust") is not None]
            share = max(0.02, sum(1 for d in both if G[(p, d)]["era5_gust"] >= 60) / max(1, len(both)))
            vals = sorted(sv[d] for d in tun if d in sv)
            w = vals[min(len(vals) - 1, max(0, math.ceil((1 - share) * len(vals)) - 1))]
            W[p] = {"w_kmh": w, "era5_share": round(share, 4), "tuning_days": len(vals)}
            meas[p] = sv
            rankf[p] = (lambda vs: (lambda x: sum(1 for v in vs if v <= x) / len(vs)))(vals)
        R["event_thresholds"] = W
        ev = lambda p, d: None if d not in meas[p] else meas[p][d] >= W[p]["w_kmh"]

        # ---- version 2's maps and thresholds on this tuning period (all points, as version 2 did)
        tmap = V2.fit_maps(pts, G, "gust_today", "era5_gust", TL, TH)
        gmaps = {L: V2.fit_maps(pts, G, f"gust_d{L}", "era5_gust", TL, TH) for L in (1, 2)}
        pr = [(gmaps[1][p](r["gust_d1"]), r["era5_gust"]) for (p, d), r in G.items() if TL <= d <= TH and p in gmaps[1]
              and r.get("gust_d1") is not None and r.get("era5_gust") is not None]
        kD, kT = V2.choose_k(pr, 60, 0.75), V2.choose_k(pr, 50, 0.80)
        D60, T50 = 60 * kD[0], 50 * kT[0]
        R["v2_thresholds"] = {"dont_go_out_gust_kmh": round(D60, 1), "take_care_gust_kmh": round(T50, 1)}

        # ---- M1: the watch against measured wind (and ERA5 on the same point-days)
        R["M1"] = {}
        for L in (1, 2):
            meas_items, era_items = [], []
            for p in chosen:
                if p not in gmaps[L] or p not in tmap: continue
                for d in days(SL, SH):
                    r = G.get((p, d), {}); td = G.get((p, prev(d, L)), {})
                    f, today, e5, me = r.get(f"gust_d{L}"), td.get("gust_today"), r.get("era5_gust"), ev(p, d)
                    if None in (f, today, e5, me): continue
                    cf, ct = gmaps[L][p](f), tmap[p](today)
                    warn = cf >= D60 or (ct >= D60 and cf >= T50)
                    meas_items.append((d, p, me, warn)); era_items.append((d, p, e5 >= 60, warn))
            R["M1"][str(L)] = {"against_measured": judged(meas_items), "against_era5_same_days": judged(era_items),
                               "agreement_measured_vs_era5_events": round(sum(1 for a, b in zip(meas_items, era_items) if a[2] == b[2]) / max(1, len(meas_items)), 3),
                               "by_coast_measured": by_coast(meas_items)}

        # ---- M2: logistic regression per season and lead
        sea = season(SL)  # Test A is all SW, Test B all NE
        plist = sorted(chosen)

        def features(p, d, L, use_mjo=True, use_meas=True):
            r = G.get((p, d), {}); f = r.get(f"gust_d{L}")
            issue = prev(d, L)
            if f is None or p not in gmaps[L]: return None
            x = [gmaps[L][p](f)]
            if use_meas:
                m = meas[p].get(issue)
                if m is None: return None
                x.append(rankf[p](m))
            if use_mjo:
                mm = mjo.get(prev(issue, 1))
                if mm is None: return None
                x += [mm[0], mm[1]]
            return x + [1.0 if p == q else 0.0 for q in plist]

        def fit_and_score(use_mjo, use_meas, truth="measured"):
            out, thr = {}, None
            models = {}
            for L in (1, 2):
                X, y = [], []
                for p in plist:
                    for d in tun:
                        if season(d) != sea: continue
                        e = ev(p, d); x = features(p, d, L, use_mjo, use_meas)
                        if e is None or x is None: continue
                        X.append(x); y.append(1 if e else 0)
                X = np.array(X, float); y = np.array(y)
                nc = X.shape[1] - len(plist)
                mu, sd = X[:, :nc].mean(0), X[:, :nc].std(0); sd[sd == 0] = 1
                Xs = X.copy(); Xs[:, :nc] = (X[:, :nc] - mu) / sd
                m = LogisticRegression(C=1.0, max_iter=2000).fit(Xs, y)
                models[L] = (m, mu, sd, nc)
                if L == 1:
                    pr_ = m.predict_proba(Xs)[:, 1]; evs = pr_[y == 1]
                    thr = 0.01
                    for c100 in range(99, 0, -1):
                        c = c100 / 100
                        if len(evs) and (evs >= c).mean() >= 0.75: thr = c; break
                    out["threshold"] = thr; out["tuning_events"] = int(y.sum()); out["tuning_rows"] = int(len(y))
            for L in (1, 2):
                m, mu, sd, nc = models[L]; items = []
                for p in plist:
                    for d in days(SL, SH):
                        x = features(p, d, L, use_mjo, use_meas)
                        e = ev(p, d) if truth == "measured" else (None if G.get((p, d), {}).get("era5_gust") is None else G[(p, d)]["era5_gust"] >= 60)
                        if x is None or e is None: continue
                        xs = np.array(x, float); xs[:nc] = (xs[:nc] - mu) / sd
                        items.append((d, p, e, m.predict_proba(xs.reshape(1, -1))[0, 1] >= thr))
                out[str(L)] = judged(items); out[str(L)]["by_coast"] = by_coast(items)
            out["passes"] = all(out[k]["passes"] for k in ("1", "2"))
            return out

        use_mjo = bool(mjo)
        R["M2"] = fit_and_score(use_mjo, True)
        R["M2_without_mjo"] = fit_and_score(False, True)
        R["M2_without_measured_today"] = fit_and_score(use_mjo, False) if use_mjo else "same as forecast-only (no MJO)"
        R["M2_against_era5"] = fit_and_score(use_mjo, True, truth="era5")
        # "like yesterday": today's measured wind at or above w
        R["like_yesterday"] = {}
        for L in (1, 2):
            items = []
            for p in plist:
                for d in days(SL, SH):
                    e, t = ev(p, d), ev(p, prev(d, L))
                    if e is None or t is None: continue
                    items.append((d, p, e, t))
            R["like_yesterday"][str(L)] = judged(items)
        R["M2_passes"] = R["M2"]["passes"]
        rep["tests"][T] = R

    ok = [rep["tests"][T].get("M2_passes") for T in TESTS]
    rep["verdict"] = ("not enough measured data" if any(rep["tests"][T].get("verdict") for T in TESTS)
                      else "PASSES" if all(ok) else "FAILS")
    out = ROOT / "reports/experiments/sea_fix_v5.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(rep, indent=1, default=str))
    print(json.dumps(rep, indent=1, default=str))


if __name__ == "__main__":
    main()
