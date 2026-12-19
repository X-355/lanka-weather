"""Sea card fix v7 (rules: RULES.md here).

  python score_v7.py seen     Part 1: version 7 on version 6's Test A and B (already seen; decides nothing)
  python score_v7.py freeze   Part 2: fit on 19 Jan 2024 - 15 Dec 2026 and save data/sea_record/model_v7.json

Version 6's model, fitted separately for the east/north and west/south coast groups.
"""
from __future__ import annotations

import bisect
import csv
import json
import math
import sys
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "experiments/sea_fix_v2"))
sys.path.insert(0, str(ROOT / "experiments/sea_fix_v5"))
import score_v2 as V2  # noqa: E402
import score_v5 as V5  # noqa: E402

GROUPS = {"east_north": ["Arugam Bay", "Batticaloa", "Trincomalee", "Mullaitivu", "Point Pedro"],
          "west_south": ["Beruwala", "Chilaw", "Colombo", "Galle", "Hambantota", "Kalpitiya", "Mannar", "Matara", "Negombo"]}
TESTS = {"A": {"tuning": ("2024-01-19", "2025-05-31"), "test": ("2025-06-01", "2025-09-30"), "season": "SW"},
         "B": {"tuning": ("2024-01-19", "2025-09-30"), "test": ("2025-10-01", "2026-01-31"), "season": "NE"}}
FREEZE = ("2024-01-19", "2026-12-15")


def load_romi():
    with open(ROOT / "experiments/sea_fix_v6/data/romi.csv") as f:
        return {r["date"]: (float(r["pc1"]), float(r["pc2"])) for r in csv.DictReader(f)}


def qarrays(pairs):
    """Version 2's quantile map (score_v2.qmap), as two arrays of 101 quantiles so it can be saved."""
    fs = sorted(f for f, _ in pairs); ts = sorted(t for _, t in pairs)
    q = lambda xs, p: xs[min(len(xs) - 1, max(0, round(p * (len(xs) - 1))))]
    return [q(fs, p / 100) for p in range(101)], [q(ts, p / 100) for p in range(101)]


def qapply(fq, tq, x):
    """Identical to score_v2.qmap's mapping."""
    if x is None: return None
    if x <= fq[0]: return tq[0]
    if x >= fq[-1]: return tq[-1]
    i = bisect.bisect_right(fq, x) - 1
    while i < 100 and fq[i + 1] == fq[i]: i += 1
    if i >= 100: return tq[-1]
    a, b = fq[i], fq[i + 1]; w = (x - a) / (b - a) if b > a else 0
    return tq[i] + w * (tq[i + 1] - tq[i])


def fit_maps(G, pts, col, lo, hi):
    out = {}
    for p in pts:
        pr = [(r[col], r["era5_gust"]) for (pp, d), r in G.items() if pp == p and lo <= d <= hi
              and r.get(col) is not None and r.get("era5_gust") is not None]
        if len(pr) >= 30: out[p] = qarrays(pr)
    return out


def build(G, mjo, lo, hi):
    """Maps on lo..hi (all days), and one model per season, group and lead."""
    pts = sorted({p for p, _ in G})
    maps = {"today": fit_maps(G, pts, "gust_today", lo, hi), "d1": fit_maps(G, pts, "gust_d1", lo, hi),
            "d2": fit_maps(G, pts, "gust_d2", lo, hi)}

    def feats(p, d, L, plist):
        r = G.get((p, d), {}); issue = V5.prev(d, L); td = G.get((p, issue), {})
        f, today, m = r.get(f"gust_d{L}"), td.get("gust_today"), mjo.get(V5.prev(issue, 1))
        if None in (f, today, m) or p not in maps[f"d{L}"] or p not in maps["today"]: return None
        return [qapply(*maps[f"d{L}"][p], f), qapply(*maps["today"][p], today), m[0], m[1]] + [1.0 if p == q else 0.0 for q in plist]

    models, thresholds, info = {}, {}, {}
    for sea in ("SW", "NE"):
        days = [d for d in V5.days(lo, hi) if V5.season(d) == sea]
        for g, plist in GROUPS.items():
            for L in (1, 2):
                X, y = [], []
                for p in plist:
                    for d in days:
                        x = feats(p, d, L, plist); e = G.get((p, d), {}).get("era5_gust")
                        if x is None or e is None: continue
                        X.append(x); y.append(int(e >= 60))
                X = np.array(X, float); y = np.array(y); nc = 4
                mu, sd = X[:, :nc].mean(0), X[:, :nc].std(0); sd[sd == 0] = 1
                Xs = X.copy(); Xs[:, :nc] = (X[:, :nc] - mu) / sd
                m = LogisticRegression(C=1.0, max_iter=2000).fit(Xs, y)
                models.setdefault(sea, {}).setdefault(g, {})[str(L)] = {
                    "coef": [float(c) for c in m.coef_[0]], "intercept": float(m.intercept_[0]),
                    "mu": [float(v) for v in mu], "sd": [float(v) for v in sd], "points": plist}
                if L == 1:
                    pr = m.predict_proba(Xs)[:, 1]; ev = pr[y == 1]; thr = 0.01
                    for c100 in range(99, 0, -1):
                        if len(ev) and (ev >= c100 / 100).mean() >= 0.75: thr = c100 / 100; break
                    thresholds.setdefault(sea, {})[g] = thr
                    info.setdefault(sea, {})[g] = {"tuning_events": int(y.sum()), "tuning_rows": int(len(y)),
                                                   "mjo_weights_standardised": [round(float(c), 3) for c in m.coef_[0][2:4]]}
    return {"maps": maps, "models": models, "thresholds": thresholds, "info": info}, feats


def chance(M, sea, g, L, x4, p):
    """x4 = [mapped forecast gust, mapped today gust, pc1, pc2]."""
    m = M["models"][sea][g][str(L)]
    xs = [(x4[i] - m["mu"][i]) / m["sd"][i] for i in range(4)] + [1.0 if p == q else 0.0 for q in m["points"]]
    z = m["intercept"] + sum(c * v for c, v in zip(m["coef"], xs))
    return 1 / (1 + math.exp(-z))


def group_of(p): return next(g for g, ps in GROUPS.items() if p in ps)


def seen():
    G = V2.load(V2.V2); mjo = load_romi()
    rep = {"rules": "experiments/sea_fix_v7/RULES.md", "part": "1 (already seen; decides nothing)", "tests": {}}
    for T, spec in TESTS.items():
        (TL, TH), (SL, SH), sea = spec["tuning"], spec["test"], spec["season"]
        M, feats = build(G, mjo, TL, TH)
        R = {"season": sea, "test": [SL, SH], "thresholds": M["thresholds"][sea], "info": M["info"][sea]}
        for L in (1, 2):
            items = []
            for g, plist in GROUPS.items():
                for p in plist:
                    for d in V5.days(SL, SH):
                        x = feats(p, d, L, plist); e = G.get((p, d), {}).get("era5_gust")
                        if x is None or e is None: continue
                        items.append((d, p, e >= 60, chance(M, sea, g, L, x[:4], p) >= M["thresholds"][sea][g]))
            R[str(L)] = V5.judged(items); R[str(L)]["by_coast"] = {
                g: V2.contingency([(e, w) for _, p, e, w in items if p in GROUPS[g]]) for g in GROUPS}
        R["passes"] = R["1"]["passes"] and R["2"]["passes"]
        rep["tests"][T] = R
    rep["would_pass_if_it_were_clean"] = all(rep["tests"][T]["passes"] for T in TESTS)
    out = ROOT / "reports/experiments/sea_fix_v7_seen.json"
    out.write_text(json.dumps(rep, indent=1)); print(json.dumps(rep, indent=1))


def freeze():
    G = V2.load(V2.V2); mjo = load_romi()
    M, _ = build(G, mjo, *FREEZE)
    M.update({"version": 7, "rules": "experiments/sea_fix_v7/RULES.md", "fitted_on": list(FREEZE), "groups": GROUPS,
              "events": "ERA5 gust >= 60 km/h", "seasons": {"SW": "May-Sep", "NE": "Oct-Apr"}})
    M["maps"] = {k: {p: {"f": f, "t": t} for p, (f, t) in v.items()} for k, v in M["maps"].items()}
    out = ROOT / "data/sea_record/model_v7.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(M, indent=0))
    print("frozen:", out, "thresholds", M["thresholds"], "info", json.dumps(M["info"]))


if __name__ == "__main__":
    {"seen": seen, "freeze": freeze}[sys.argv[1]]()
