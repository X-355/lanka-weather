"""Sea card fix v3 (Bay of Bengal gate): score once, as experiments/sea_fix_v3/RULES.md says (written before the
forecast-pressure data arrived). Uses version 2's helpers and data; writes reports/experiments/sea_fix_v3.json."""
import csv, gzip, importlib.util, json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("v2", ROOT / "experiments/sea_fix_v2/score_v2.py"); v2 = importlib.util.module_from_spec(spec); spec.loader.exec_module(v2)
PDIR = ROOT / "experiments/sea_fix_v3/data"
EAST = {"Arugam Bay", "Batticaloa", "Trincomalee", "Mullaitivu", "Point Pedro"}
TL, TH = "2024-01-19", "2025-05-31"


def gradient():
    f = PDIR / "pressure_daily_gradient.csv.gz"
    if not f.exists(): f = PDIR / "pressure_daily.csv.gz"
    P = defaultdict(dict)
    with gzip.open(f, "rt") as fh:
        for r in csv.DictReader(fh):
            for L in (1, 2):
                v = v2.num(r[f"fc_mslp_d{L}"])
                if v is not None: P[(r["point"], L)][r["date"]] = v
    G = {}
    for L in (1, 2):
        a, b = P[("Sri Lanka (Colombo)", L)], P[("Central Bay", L)]
        G[L] = {d: round(a[d] - b[d], 2) for d in a if d in b}
    return G


def main():
    D = v2.load(v2.V2); pts = sorted({p for p, _ in D}); GR = gradient()
    tmap = v2.fit_maps(pts, D, "gust_today", "era5_gust", TL, TH)
    gmap = {L: v2.fit_maps(pts, D, f"gust_d{L}", "era5_gust", TL, TH) for L in (1, 2)}
    pr = [(gmap[1][p](r["gust_d1"]), r["era5_gust"]) for (p, d), r in D.items() if TL <= d <= TH and p in gmap[1]
          and r.get("gust_d1") is not None and r.get("era5_gust") is not None]
    kD = v2.choose_k(pr, 60, 0.75); kT = v2.choose_k(pr, 50, 0.80)
    D60, T50 = 60 * kD[0], 50 * kT[0]

    def items(lo, hi, L, gate=None, only=None):
        out = []
        for (p, d), r in D.items():
            if not (lo <= d <= hi) or (only and p not in only) or p not in gmap[L] or p not in tmap: continue
            tr, f = r.get("era5_gust"), r.get(f"gust_d{L}")
            td = D.get((p, v2.prev(d, L)), {}); today, today_tr = td.get("gust_today"), td.get("era5_gust")
            if None in (tr, f, today, today_tr): continue
            cf, ct = gmap[L][p](f), tmap[p](today)
            warn = cf >= D60 or (ct >= D60 and cf >= T50)
            if gate is not None and 6 <= int(d[5:7]) <= 9:
                g = GR[L].get(d)
                if g is None: continue
                warn = warn and g >= gate
            out.append({"day": d, "ev": tr >= 60, "warn": warn, "old": f >= 60, "pers": today_tr >= 60})
        return out

    # ---- choose g on June-September 2024, lead 1
    base = [x for x in items("2024-06-01", "2024-09-30", 1) if x["ev"] and x["warn"]]
    gate_g, kept = None, None
    for g10 in range(60, -21, -1):
        g = g10 / 10
        gated = [x for x in items("2024-06-01", "2024-09-30", 1, gate=g) if x["ev"] and x["warn"]]
        if base and len(gated) / len(base) >= 0.75: gate_g, kept = g, round(len(gated) / len(base), 3); break
    if gate_g is None: gate_g, kept = -2.0, None
    rep = {"rules": "experiments/sea_fix_v3/RULES.md", "thresholds": {"dont_go_out_gust_kmh": round(D60, 1), "take_care_gust_kmh": round(T50, 1)},
           "bay_gate_hpa": gate_g, "gate_keeps_share_of_2024_catches": kept, "gate_tuning_catches_ungated": len(base)}

    def summary(xs, key="warn"):
        by = defaultdict(list)
        for x in xs: by[x["day"]].append((x["ev"], x[key]))
        c = v2.contingency([(x["ev"], x[key]) for x in xs]); ci = v2.boot_rate(by) if c["events"] else (None, None)
        return c, list(ci)

    A = {"test": ["2025-06-01", "2025-09-30"], "leads": {}}
    for L in (1, 2):
        xs = items("2025-06-01", "2025-09-30", L, gate=gate_g); c, ci = summary(xs)
        x2 = items("2025-06-01", "2025-09-30", L); c2, _ = summary(x2)
        A["leads"][str(L)] = {"n": len(xs), "v3": c, "hit_rate_interval": ci, "v2_no_gate": c2,
                              "old_card": summary(xs, "old")[0], "like_yesterday": summary(xs, "pers")[0], "passes": v2.safety_pass(c, ci)}
    A["passes"] = all(A["leads"][k]["passes"] for k in ("1", "2"))
    B = {"test": ["2025-10-01", "2026-01-31"], "leads": {}}
    for L in (1, 2):
        xs = items("2025-10-01", "2026-01-31", L); c, ci = summary(xs)
        xe = items("2025-10-01", "2026-01-31", L, only=EAST); ce, cie = summary(xe)
        B["leads"][str(L)] = {"n": len(xs), "watch": c, "hit_rate_interval": ci, "old_card": summary(xs, "old")[0],
                              "like_yesterday": summary(xs, "pers")[0], "east_north": {"watch": ce, "hit_rate_interval": cie},
                              "passes": c["events"] > 0 and v2.safety_pass(c, ci)}
    B["passes"] = all(B["leads"][k]["passes"] for k in ("1", "2"))
    rep["testA_2025_sw_monsoon"] = A; rep["testB_storm_season"] = B
    (ROOT / "reports/experiments/sea_fix_v3.json").write_text(json.dumps(rep, indent=1)); print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
