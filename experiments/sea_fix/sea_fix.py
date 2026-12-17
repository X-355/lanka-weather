"""Sea card fix: tune on one period, test once on another. Rules: experiments/sea_fix/RULES.md (fixed before the
data was opened). Reads experiments/sea_fix/data/sea_daily.csv.gz; writes reports/experiments/sea_fix.json."""
import bisect, csv, datetime as dt, gzip, json, random, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "experiments/sea_fix/data/sea_daily.csv.gz"
TEST_START, TEST_END = "2025-11-15", "2026-12-15"
FALLBACK = (("2025-11-15", "2026-05-31"), ("2026-06-01", "2026-12-15"))
MODELS = ["default", "ecmwf_wam025", "meteofrance_wave", "ncep_gfswave025"]


def num(x):
    try: return float(x)
    except (TypeError, ValueError): return None


def load():
    rows = []
    with gzip.open(DATA, "rt") as f:
        for r in csv.DictReader(f):
            rows.append({k: (v if k in ("date", "point") else num(v)) for k, v in r.items()})
    return rows


def prev(d, k): return (dt.date.fromisoformat(d) - dt.timedelta(days=k)).isoformat()


def mae(pairs): return sum(abs(f - t) for f, t in pairs) / len(pairs) if pairs else float("inf")


def linfit(pairs):
    n = len(pairs); mx = sum(f for f, _ in pairs) / n; my = sum(t for _, t in pairs) / n
    sxx = sum((f - mx) ** 2 for f, _ in pairs); sxy = sum((f - mx) * (t - my) for f, t in pairs)
    b = sxy / sxx if sxx else 1.0
    return my - b * mx, b


def qmap(pairs):
    fs = sorted(f for f, _ in pairs); ts = sorted(t for _, t in pairs)
    q = lambda xs, p: xs[min(len(xs) - 1, max(0, round(p * (len(xs) - 1))))]
    fq = [q(fs, p / 100) for p in range(101)]; tq = [q(ts, p / 100) for p in range(101)]
    def f(x):
        if x <= fq[0]: return tq[0]
        if x >= fq[-1]: return tq[-1]
        i = bisect.bisect_right(fq, x) - 1
        while i < 100 and fq[i + 1] == fq[i]: i += 1
        if i >= 100: return tq[-1]
        a, b = fq[i], fq[i + 1]; w = (x - a) / (b - a) if b > a else 0
        return tq[i] + w * (tq[i + 1] - tq[i])
    return f


def boot(by_day, stat, n=2000, seed=1):
    rnd = random.Random(seed); keys = list(by_day); out = []
    for _ in range(n):
        s = [x for _ in keys for x in by_day[rnd.choice(keys)]]
        v = stat(s)
        if v is not None: out.append(v)
    out.sort(); return out[int(0.025 * len(out))], out[int(0.975 * len(out)) - 1]


def main():
    rows = load()
    truth = {(r["point"], r["date"]): (r["truth_wave"], r["truth_gust"]) for r in rows}
    points = sorted({r["point"] for r in rows})

    # ---- split
    tune_lo = None
    tune_days_default = defaultdict(int)
    for r in rows:
        if r["date"] < TEST_START and r["wave_default_d1"] is not None and r["truth_wave"] is not None:
            tune_days_default[r["point"]] += 1
    enough = sum(1 for p in points if tune_days_default[p] >= 180) > len(points) / 2
    if enough:
        in_tune = lambda d: d < TEST_START
        in_test = lambda d: TEST_START <= d <= TEST_END
        split = {"tuning": ["(earliest)", prev(TEST_START, 1)], "test": [TEST_START, TEST_END], "fallback_used": False}
    else:
        (a, b), (c, e) = FALLBACK
        in_tune = lambda d: a <= d <= b
        in_test = lambda d: c <= d <= e
        split = {"tuning": [a, b], "test": [c, e], "fallback_used": True}
    split["tuning_default_days_by_point"] = dict(tune_days_default)

    rep = {"rules": "experiments/sea_fix/RULES.md", "split": split, "leads": {}}
    chosen = {}
    for L in (1, 2):
        T = [r for r in rows if in_tune(r["date"]) and r["truth_wave"] is not None]
        n_tune = len(T)
        cov = {m: sum(1 for r in T if r[f"wave_{m}_d{L}"] is not None) / max(1, n_tune) for m in MODELS}
        maes = {m: mae([(r[f"wave_{m}_d{L}"], r["truth_wave"]) for r in T if r[f"wave_{m}_d{L}"] is not None])
                for m in MODELS if cov[m] >= 0.8}
        B = min(maes, key=maes.get) if maes else "default"
        S = B if maes.get(B, 9) < maes.get("default", 9) else "default"
        col = f"wave_{S}_d{L}"
        fitsC, fitsD = {}, {}
        for p in points:
            pr = [(r[col], r["truth_wave"]) for r in T if r["point"] == p and r[col] is not None]
            if len(pr) >= 30: fitsC[p] = linfit(pr); fitsD[p] = qmap(pr)
        def waveA(r): return r[f"wave_default_d{L}"]
        def waveB(r): return r[f"wave_{B}_d{L}"]
        def waveC(r):
            x = r[col]; ab = fitsC.get(r["point"])
            return None if x is None or ab is None else max(0.0, ab[0] + ab[1] * x)
        def waveD(r):
            x = r[col]; q = fitsD.get(r["point"])
            return None if x is None or q is None else q(x)
        fns = {"A": waveA, "B": waveB, "C": waveC, "D": waveD}
        tmae = {}
        for k, fn in fns.items():
            pr = [(fn(r), r["truth_wave"]) for r in T]; pr = [x for x in pr if x[0] is not None]
            tmae[k] = round(mae(pr), 4)
        if L == 1: method = min(tmae, key=tmae.get)
        else: method = chosen[1]["wave_method"]
        # gusts
        Tg = [r for r in T if r["truth_gust"] is not None and r[f"gust_d{L}"] is not None]
        gfit = {}
        for p in points:
            pr = [(r[f"gust_d{L}"], r["truth_gust"]) for r in Tg if r["point"] == p]
            if len(pr) >= 30: gfit[p] = linfit(pr)
        gE = lambda r: r[f"gust_d{L}"]
        gF = lambda r: (None if r[f"gust_d{L}"] is None or r["point"] not in gfit else max(0.0, gfit[r["point"]][0] + gfit[r["point"]][1] * r[f"gust_d{L}"]))
        gm = {}
        for p in points:
            pr = [r for r in Tg if r["point"] == p and p in gfit]
            if not pr: gm[p] = "E"; continue
            gm[p] = "F" if mae([(gF(r), r["truth_gust"]) for r in pr]) < mae([(gE(r), r["truth_gust"]) for r in pr]) else "E"
        gust = lambda r: (gF(r) if gm.get(r["point"]) == "F" else gE(r))
        chosen[L] = {"best_single_model": B, "source": S, "coverage": {k: round(v, 3) for k, v in cov.items()},
                     "tuning_mae_by_model": {k: round(v, 4) for k, v in maes.items()}, "tuning_mae_by_method": tmae,
                     "wave_method": method, "gust_method_by_point": gm, "wave": fns[method], "gust": gust}

    # ---- thresholds (tuning period, lead 1)
    W1, G1 = chosen[1]["wave"], chosen[1]["gust"]
    T1 = [r for r in rows if in_tune(r["date"]) and r["truth_wave"] is not None and r["truth_gust"] is not None]
    T1 = [(W1(r), G1(r), r["truth_wave"], r["truth_gust"]) for r in T1]
    T1 = [x for x in T1 if x[0] is not None and x[1] is not None]
    def pick(wt, gt, need):
        ev = [x for x in T1 if x[2] >= wt or x[3] >= gt]
        for k100 in range(100, 59, -1):
            k = k100 / 100
            hit = sum(1 for x in ev if x[0] >= wt * k or x[1] >= gt * k) / max(1, len(ev))
            if hit >= need: return k, round(hit, 3), len(ev)
        k = 0.60; hit = sum(1 for x in ev if x[0] >= wt * k or x[1] >= gt * k) / max(1, len(ev))
        return k, round(hit, 3), len(ev)
    kD = pick(2.5, 60, 0.75); kT = pick(1.5, 50, 0.80)
    rep["thresholds"] = {"dont_go_out": {"k": kD[0], "waves_m": round(2.5 * kD[0], 2), "gusts_kmh": round(60 * kD[0], 1),
                                         "tuning_hit_rate": kD[1], "tuning_events": kD[2]},
                         "take_care": {"k": kT[0], "waves_m": round(1.5 * kT[0], 2), "gusts_kmh": round(50 * kT[0], 1),
                                       "tuning_hit_rate": kT[1], "tuning_events": kT[2]}}

    def lvl_new(w, g):
        if w >= 2.5 * kD[0] or g >= 60 * kD[0]: return 2
        if w >= 1.5 * kT[0] or g >= 50 * kT[0]: return 1
        return 0
    def lvl_old(w, g):
        if w >= 2.5 or g >= 60: return 2
        if w >= 1.5 or g >= 50: return 1
        return 0

    # ---- test, once
    verdict = {}
    for L in (1, 2):
        W, G = chosen[L]["wave"], chosen[L]["gust"]
        R = []
        for r in rows:
            if not in_test(r["date"]): continue
            tw, tg = r["truth_wave"], r["truth_gust"]; pw, pg = truth.get((r["point"], prev(r["date"], L)), (None, None))
            w, g, ow, og = W(r), G(r), r[f"wave_default_d{L}"], r[f"gust_d{L}"]
            if None in (tw, tg, pw, pg, w, g, ow, og): continue
            R.append({"day": r["date"], "tw": tw, "tg": tg, "pw": pw, "pg": pg, "w": w, "g": g, "ow": ow, "og": og})
        by_day = defaultdict(list)
        for x in R: by_day[x["day"]].append(x)
        m = lambda xs, k: sum(abs(x[k] - x["tw"]) for x in xs) / len(xs)
        dm = lambda xs: m(xs, "w") - m(xs, "pw")
        lo, hi = boot(by_day, dm)
        errs = sorted(abs(x["w"] - x["tw"]) for x in R)
        t1 = {"n": len(R), "days": len(by_day), "mae_fixed_m": round(m(R, "w"), 3), "mae_old_m": round(m(R, "ow"), 3),
              "mae_persistence_m": round(m(R, "pw"), 3), "difference_vs_persistence": [round(dm(R), 3), round(lo, 3), round(hi, 3)],
              "median_abs_error_m": round(errs[len(errs) // 2], 2), "passes": hi < 0}

        def cont(xs, fw, fg, lvlf, thr):
            h = mi = fa = 0
            for x in xs:
                o = lvl_old(x["tw"], x["tg"]) >= thr; p = lvlf(x[fw], x[fg]) >= thr
                h += o and p; mi += o and not p; fa += p and not o
            return h, mi, fa
        csi = lambda c: c[0] / sum(c) if sum(c) else None
        def stats(c):
            return {"events": c[0] + c[1], "hits": c[0], "misses": c[1], "false_alarms": c[2],
                    "hit_rate": round(c[0] / (c[0] + c[1]), 3) if c[0] + c[1] else None,
                    "false_alarm_share": round(c[2] / (c[0] + c[2]), 3) if c[0] + c[2] else None, "csi": round(csi(c), 3) if csi(c) is not None else None}
        cN, cP, cO = cont(R, "w", "g", lvl_new, 1), cont(R, "pw", "pg", lvl_old, 1), cont(R, "ow", "og", lvl_old, 1)
        dcsi = lambda xs: (lambda a, b: None if a is None or b is None else a - b)(csi(cont(xs, "w", "g", lvl_new, 1)), csi(cont(xs, "pw", "pg", lvl_old, 1)))
        lo2, hi2 = boot(by_day, dcsi)
        sN = stats(cN)
        t2 = {"fixed": sN, "persistence": stats(cP), "old_card": stats(cO),
              "csi_difference_vs_persistence": [round(dcsi(R), 3), round(lo2, 3), round(hi2, 3)],
              "passes": sN["hit_rate"] is not None and sN["hit_rate"] >= 0.70 and hi2 > 0}
        dN, dP, dO = cont(R, "w", "g", lvl_new, 2), cont(R, "pw", "pg", lvl_old, 2), cont(R, "ow", "og", lvl_old, 2)
        hr = lambda xs: (lambda c: c[0] / (c[0] + c[1]) if c[0] + c[1] else None)(cont(xs, "w", "g", lvl_new, 2))
        lo3, hi3 = boot(by_day, hr)
        s3 = stats(dN)
        t3 = {"fixed": s3, "hit_rate_interval": [round(lo3, 3), round(hi3, 3)], "persistence": stats(dP), "old_card": stats(dO),
              "passes": s3["hit_rate"] is not None and s3["hit_rate"] >= 0.70 and lo3 >= 0.55
                        and s3["false_alarm_share"] is not None and s3["false_alarm_share"] <= 0.60}
        rep["leads"][str(L)] = {"choice": {k: v for k, v in chosen[L].items() if k not in ("wave", "gust")},
                                "wave_height": t1, "rough_warnings": t2, "dont_go_out": t3}
        verdict[L] = (t1["passes"], t2["passes"], t3["passes"])
    rep["verdict"] = {"wave_height": all(v[0] for v in verdict.values()), "rough_warnings": all(v[1] for v in verdict.values()),
                      "dont_go_out": all(v[2] for v in verdict.values())}
    rep["verdict"]["card_switches"] = rep["verdict"]["rough_warnings"] and rep["verdict"]["dont_go_out"]
    out = ROOT / "reports/experiments/sea_fix.json"
    out.write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
