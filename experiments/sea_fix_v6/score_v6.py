"""Sea card fix v6: score once, exactly as experiments/sea_fix_v6/RULES.md says (written before the MJO data was fetched).

Reads experiments/sea_fix_v2/data/v2_daily.csv.gz and this folder's data/romi.csv; writes
reports/experiments/sea_fix_v6.json and prints it.
"""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "experiments/sea_fix_v2"))
sys.path.insert(0, str(ROOT / "experiments/sea_fix_v5"))
import score_v2 as V2  # noqa: E402  (version 2's quantile maps, thresholds, contingency)
import score_v5 as V5  # noqa: E402  (bootstrap with seed 20261219, coast split, day helpers)

HERE = Path(__file__).resolve().parent
TESTS = {"A": {"tuning": ("2024-01-19", "2025-05-31"), "test": ("2025-06-01", "2025-09-30"), "season": "SW"},
         "B": {"tuning": ("2024-01-19", "2025-09-30"), "test": ("2025-10-01", "2026-01-31"), "season": "NE"}}


def load_romi():
    p = HERE / "data/romi.csv"
    if not p.exists(): return {}
    with open(p) as f:
        return {r["date"]: (float(r["pc1"]), float(r["pc2"])) for r in csv.DictReader(f)}


def main():
    G = V2.load(V2.V2)
    pts = sorted({p for p, _ in G})
    mjo = load_romi()
    rep = {"rules": "experiments/sea_fix_v6/RULES.md", "mjo_days": len(mjo), "mjo_period": [min(mjo), max(mjo)] if mjo else None, "tests": {}}
    need = [V5.prev(d, 1) for T in TESTS.values() for lohi in (T["tuning"], T["test"]) for d in V5.days(*lohi)]
    covered = sum(1 for d in need if d in mjo) / len(need)
    rep["mjo_coverage_of_needed_days"] = round(covered, 3)
    if not mjo or covered < 0.9:
        rep["verdict"] = "no usable MJO data"
        (ROOT / "reports/experiments/sea_fix_v6.json").write_text(json.dumps(rep, indent=1)); print(json.dumps(rep, indent=1)); return

    for T, spec in TESTS.items():
        TL, TH = spec["tuning"]; SL, SH = spec["test"]; sea = spec["season"]
        tun = [d for d in V5.days(TL, TH) if V5.season(d) == sea]
        tmap = V2.fit_maps(pts, G, "gust_today", "era5_gust", TL, TH)
        gmaps = {L: V2.fit_maps(pts, G, f"gust_d{L}", "era5_gust", TL, TH) for L in (1, 2)}
        R = {"tuning": [TL, TH], "season": sea, "test": [SL, SH]}

        def feats(p, d, L, use_mjo):
            r = G.get((p, d), {}); issue = V5.prev(d, L); td = G.get((p, issue), {})
            f, today = r.get(f"gust_d{L}"), td.get("gust_today")
            if f is None or today is None or p not in gmaps[L] or p not in tmap: return None
            x = [gmaps[L][p](f), tmap[p](today)]
            if use_mjo:
                m = mjo.get(V5.prev(issue, 1))
                if m is None: return None
                x += [m[0], m[1]]
            return x + [1.0 if p == q else 0.0 for q in pts]

        def truth(p, d):
            e = G.get((p, d), {}).get("era5_gust")
            return None if e is None else e >= 60

        def run(use_mjo):
            out, models, thr = {}, {}, None
            for L in (1, 2):
                X, y = [], []
                for p in pts:
                    for d in tun:
                        x, e = feats(p, d, L, use_mjo), truth(p, d)
                        if x is None or e is None: continue
                        X.append(x); y.append(int(e))
                X = np.array(X, float); y = np.array(y); nc = X.shape[1] - len(pts)
                mu, sd = X[:, :nc].mean(0), X[:, :nc].std(0); sd[sd == 0] = 1
                Xs = X.copy(); Xs[:, :nc] = (X[:, :nc] - mu) / sd
                m = LogisticRegression(C=1.0, max_iter=2000).fit(Xs, y); models[L] = (m, mu, sd, nc)
                if L == 1:
                    pr = m.predict_proba(Xs)[:, 1]; ev = pr[y == 1]; thr = 0.01
                    for c100 in range(99, 0, -1):
                        if len(ev) and (ev >= c100 / 100).mean() >= 0.75: thr = c100 / 100; break
                    out.update({"threshold": thr, "tuning_events": int(y.sum()), "tuning_rows": int(len(y))})
                    if use_mjo: out["mjo_coefficients_standardised"] = [round(float(c), 3) for c in m.coef_[0][2:4]]
            for L in (1, 2):
                m, mu, sd, nc = models[L]; items = []
                for p in pts:
                    for d in V5.days(SL, SH):
                        x, e = feats(p, d, L, use_mjo), truth(p, d)
                        if x is None or e is None: continue
                        xs = np.array(x, float); xs[:nc] = (xs[:nc] - mu) / sd
                        items.append((d, p, e, bool(m.predict_proba(xs.reshape(1, -1))[0, 1] >= thr)))
                out[str(L)] = V5.judged(items); out[str(L)]["by_coast"] = V5.by_coast(items)
            out["passes"] = all(out[k]["passes"] for k in ("1", "2"))
            return out

        R["v6"] = run(True)
        R["v6_without_mjo"] = run(False)
        # version 2's watch on the same test days (its own thresholds on this tuning period)
        pr = [(gmaps[1][p](r["gust_d1"]), r["era5_gust"]) for (p, d), r in G.items() if TL <= d <= TH and p in gmaps[1]
              and r.get("gust_d1") is not None and r.get("era5_gust") is not None]
        kD, kT = V2.choose_k(pr, 60, 0.75), V2.choose_k(pr, 50, 0.80); D60, T50 = 60 * kD[0], 50 * kT[0]
        R["v2_watch"] = {}
        for L in (1, 2):
            items = []
            for p in pts:
                if p not in gmaps[L] or p not in tmap: continue
                for d in V5.days(SL, SH):
                    r = G.get((p, d), {}); td = G.get((p, V5.prev(d, L)), {})
                    f, today, e = r.get(f"gust_d{L}"), td.get("gust_today"), truth(p, d)
                    if None in (f, today, e): continue
                    cf, ct = gmaps[L][p](f), tmap[p](today)
                    items.append((d, p, e, cf >= D60 or (ct >= D60 and cf >= T50)))
            R["v2_watch"][str(L)] = V5.judged(items)
        rep["tests"][T] = R

    v6 = all(rep["tests"][T]["v6"]["passes"] for T in TESTS)
    nomjo = all(rep["tests"][T]["v6_without_mjo"]["passes"] for T in TESTS)
    rep["verdict"] = ("PASSES" if v6 else "FAILS")
    rep["mjo_made_the_difference"] = bool(v6 and not nomjo)
    out = ROOT / "reports/experiments/sea_fix_v6.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(rep, indent=1)); print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
