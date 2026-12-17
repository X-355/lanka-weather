"""Sea card fix v2: score once, as experiments/sea_fix_v2/RULES.md says (written before the data was downloaded).
Reads experiments/sea_fix/data/sea_daily.csv.gz (waves) and experiments/sea_fix_v2/data/v2_daily.csv.gz (gusts, today);
writes reports/experiments/sea_fix_v2.json."""
import bisect, csv, datetime as dt, gzip, json, random
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
V1 = ROOT / "experiments/sea_fix/data/sea_daily.csv.gz"
V2 = ROOT / "experiments/sea_fix_v2/data/v2_daily.csv.gz"


def num(x):
    try: return float(x)
    except (TypeError, ValueError): return None


def load(p):
    with gzip.open(p, "rt") as f:
        return {(r["point"], r["date"]): {k: (v if k in ("date", "point") else num(v)) for k, v in r.items()} for r in csv.DictReader(f)}


def prev(d, k): return (dt.date.fromisoformat(d) - dt.timedelta(days=k)).isoformat()


def qmap(pairs):
    fs = sorted(f for f, _ in pairs); ts = sorted(t for _, t in pairs)
    q = lambda xs, p: xs[min(len(xs) - 1, max(0, round(p * (len(xs) - 1))))]
    fq = [q(fs, p / 100) for p in range(101)]; tq = [q(ts, p / 100) for p in range(101)]
    def f(x):
        if x is None: return None
        if x <= fq[0]: return tq[0]
        if x >= fq[-1]: return tq[-1]
        i = bisect.bisect_right(fq, x) - 1
        while i < 100 and fq[i + 1] == fq[i]: i += 1
        if i >= 100: return tq[-1]
        a, b = fq[i], fq[i + 1]; w = (x - a) / (b - a) if b > a else 0
        return tq[i] + w * (tq[i + 1] - tq[i])
    return f


def fit_maps(pts, rows, xcol, tcol, lo, hi, same_day=True):
    """Per point quantile map of column xcol to truth tcol over tuning days lo..hi."""
    maps = {}
    for p in pts:
        pr = [(r[xcol], r[tcol]) for (pp, d), r in rows.items() if pp == p and lo <= d <= hi and r.get(xcol) is not None and r.get(tcol) is not None]
        if len(pr) >= 30: maps[p] = qmap(pr)
    return maps


def pick_k(vals, need):
    """vals: list of (corrected forecast, truth) for events (truth at or above the level). Highest k (1.00..0.60) catching >= need."""
    for k100 in range(100, 59, -1):
        k = k100 / 100
        if vals and sum(1 for f, _ in vals if f is not None and f >= k * _thr_[0]) / len(vals) >= need: return k
    return 0.60


_thr_ = [None]


def choose_k(pairs, thr, need):
    _thr_[0] = thr
    ev = [(f, t) for f, t in pairs if t >= thr]
    k = pick_k(ev, need)
    hit = sum(1 for f, _ in ev if f is not None and f >= k * thr) / max(1, len(ev))
    return k, round(hit, 3), len(ev)


def boot_rate(by_day, n=2000, seed=1):
    rnd = random.Random(seed); keys = list(by_day); out = []
    for _ in range(n):
        s = [x for _ in keys for x in by_day[rnd.choice(keys)]]
        e = [x for x in s if x[0]]
        if e: out.append(sum(1 for x in e if x[1]) / len(e))
    out.sort(); return round(out[int(0.025 * len(out))], 3), round(out[int(0.975 * len(out)) - 1], 3)


def boot(by_day, stat, n=2000, seed=1):
    rnd = random.Random(seed); keys = list(by_day); out = []
    for _ in range(n):
        s = [x for _ in keys for x in by_day[rnd.choice(keys)]]
        v = stat(s)
        if v is not None: out.append(v)
    out.sort(); return round(out[int(0.025 * len(out))], 3), round(out[int(0.975 * len(out)) - 1], 3)


def contingency(items):
    """items: (event, warned). -> hits, misses, false alarms, rates"""
    h = sum(1 for e, w in items if e and w); m = sum(1 for e, w in items if e and not w); f = sum(1 for e, w in items if w and not e)
    return {"events": h + m, "hits": h, "misses": m, "false_alarms": f,
            "hit_rate": round(h / (h + m), 3) if h + m else None, "false_alarm_share": round(f / (h + f), 3) if h + f else None,
            "csi": round(h / (h + m + f), 3) if h + m + f else None}


def safety_pass(c, ci):
    return c["hit_rate"] is not None and c["hit_rate"] >= 0.70 and ci[0] >= 0.55 and c["false_alarm_share"] is not None and c["false_alarm_share"] <= 0.60


def main():
    W = load(V1); G = load(V2)
    pts = sorted({p for p, _ in G})
    rep = {"rules": "experiments/sea_fix_v2/RULES.md"}

    # ---------------- Test 1: clean, 2025 southwest monsoon, gust warnings
    TL, TH, SL, SH = "2024-01-19", "2025-05-31", "2025-06-01", "2025-09-30"
    t1 = {"tuning": [TL, TH], "test": [SL, SH], "leads": {}}
    tmap = fit_maps(pts, G, "gust_today", "era5_gust", TL, TH)
    for L in (1, 2):
        gmap = fit_maps(pts, G, f"gust_d{L}", "era5_gust", TL, TH)
        # thresholds from lead 1 on the tuning period (the rules: chosen at lead 1, used at both leads)
        if L == 1:
            pr = [(gmap[p](r["gust_d1"]), r["era5_gust"]) for (p, d), r in G.items() if TL <= d <= TH and p in gmap
                  and r.get("gust_d1") is not None and r.get("era5_gust") is not None]
            kD = choose_k(pr, 60, 0.75); kT = choose_k(pr, 50, 0.80)
            t1["thresholds"] = {"dont_go_out_k": kD[0], "gust_kmh": round(60 * kD[0], 1), "tuning_hit": kD[1], "tuning_events": kD[2],
                                "take_care_k": kT[0], "take_care_gust_kmh": round(50 * kT[0], 1)}
        D60, T50 = 60 * kD[0], 50 * kT[0]
        items_new, items_old, items_pers, by_day = [], [], [], defaultdict(list)
        for (p, d), r in G.items():
            if not (SL <= d <= SH) or p not in gmap or p not in tmap: continue
            tr, f = r.get("era5_gust"), r.get(f"gust_d{L}")
            td = G.get((p, prev(d, L)), {}); today, today_tr = td.get("gust_today"), td.get("era5_gust")
            if None in (tr, f, today, today_tr): continue
            cf, ct = gmap[p](f), tmap[p](today)
            warn = cf >= D60 or (ct >= D60 and cf >= T50)
            ev = tr >= 60
            items_new.append((ev, warn)); items_old.append((ev, f >= 60)); items_pers.append((ev, today_tr >= 60))
            by_day[d].append((ev, warn))
        c = contingency(items_new); ci = boot_rate(by_day)
        t1["leads"][str(L)] = {"n": len(items_new), "days": len(by_day), "fixed": c, "hit_rate_interval": list(ci),
                               "old_card": contingency(items_old), "like_yesterday": contingency(items_pers), "passes": safety_pass(c, ci)}
    t1["passes"] = all(t1["leads"][k]["passes"] for k in ("1", "2"))
    rep["test1_clean_2025_monsoon"] = t1

    # ---------------- Test 2: full card, Jun - Dec 2026 (already seen)
    GL, GH, WL, WH, SL, SH = "2024-01-19", "2026-05-31", "2025-11-15", "2026-05-31", "2026-06-01", "2026-12-15"
    t2 = {"tuning_gusts": [GL, GH], "tuning_waves": [WL, WH], "test": [SL, SH], "leads": {}}
    tgmap = fit_maps(pts, G, "gust_today", "era5_gust", GL, GH)
    # today's wave map: model's today wave vs ERA5 wave the same day
    Wt = {}
    for key, r in G.items():
        if key in W: Wt[key] = {"wave_today": r.get("wave_today"), "truth_wave": W[key].get("truth_wave")}
    twmap = fit_maps(pts, Wt, "wave_today", "truth_wave", WL, WH)
    for L in (1, 2):
        gmap = fit_maps(pts, G, f"gust_d{L}", "era5_gust", GL, GH)
        wmap = fit_maps(pts, W, f"wave_default_d{L}", "truth_wave", WL, WH)
        if L == 1:
            pg = [(gmap[p](r["gust_d1"]), r["era5_gust"]) for (p, d), r in G.items() if GL <= d <= GH and p in gmap
                  and r.get("gust_d1") is not None and r.get("era5_gust") is not None]
            pw = [(wmap[p](r["wave_default_d1"]), r["truth_wave"]) for (p, d), r in W.items() if WL <= d <= WH and p in wmap
                  and r.get("wave_default_d1") is not None and r.get("truth_wave") is not None]
            kgD, kgT = choose_k(pg, 60, 0.75), choose_k(pg, 50, 0.80)
            _ = choose_k(pw, 2.5, 0.75); kwD = _; kwT = choose_k(pw, 1.5, 0.80)
            t2["thresholds"] = {"dont_go_out": {"gust_kmh": round(60 * kgD[0], 1), "wave_m": round(2.5 * kwD[0], 2), "k_gust": kgD[0], "k_wave": kwD[0],
                                                "tuning_hit_gust": kgD[1], "tuning_events_gust": kgD[2], "tuning_hit_wave": kwD[1], "tuning_events_wave": kwD[2]},
                                "take_care": {"gust_kmh": round(50 * kgT[0], 1), "wave_m": round(1.5 * kwT[0], 2), "k_gust": kgT[0], "k_wave": kwT[0]}}
        DG, DW, TG, TW = 60 * kgD[0], 2.5 * kwD[0], 50 * kgT[0], 1.5 * kwT[0]
        def lvl_old(w, g): return 2 if (w >= 2.5 or g >= 60) else 1 if (w >= 1.5 or g >= 50) else 0
        R = []
        for (p, d), r in W.items():
            if not (SL <= d <= SH): continue
            g2 = G.get((p, d), {}); tw_, tg_ = r.get("truth_wave"), g2.get("era5_gust")
            fw, fg = r.get(f"wave_default_d{L}"), g2.get(f"gust_d{L}")
            pd_ = prev(d, L); pw_, pg_ = W.get((p, pd_), {}).get("truth_wave"), G.get((p, pd_), {}).get("era5_gust")
            tdw, tdg = G.get((p, pd_), {}).get("wave_today"), G.get((p, pd_), {}).get("gust_today")
            if None in (tw_, tg_, fw, fg, pw_, pg_, tdw, tdg) or p not in wmap or p not in gmap or p not in twmap or p not in tgmap: continue
            cw, cg, ctw, ctg = wmap[p](fw), gmap[p](fg), twmap[p](tdw), tgmap[p](tdg)
            lvl = 2 if (cw >= DW or cg >= DG) else 1 if (cw >= TW or cg >= TG) else 0
            if lvl == 1 and (ctw >= DW or ctg >= DG): lvl = 2   # spell rule
            R.append({"day": d, "tw": tw_, "tg": tg_, "cw": cw, "ow": fw, "og": fg, "pw": pw_, "pg": pg_, "lvl": lvl,
                      "true": lvl_old(tw_, tg_), "old": lvl_old(fw, fg), "pers": lvl_old(pw_, pg_)})
        by_day = defaultdict(list)
        for x in R: by_day[x["day"]].append(x)
        mae = lambda xs, k: sum(abs(x[k] - x["tw"]) for x in xs) / len(xs)
        dm = lambda xs: mae(xs, "cw") - mae(xs, "pw")
        lo, hi = boot(by_day, dm)
        wave = {"mae_fixed_m": round(mae(R, "cw"), 3), "mae_old_m": round(mae(R, "ow"), 3), "mae_like_yesterday_m": round(mae(R, "pw"), 3),
                "difference_vs_like_yesterday": [round(dm(R), 3), lo, hi], "passes": hi < 0}
        rough = lambda xs, key: contingency([(x["true"] >= 1, x[key] >= 1) for x in xs])
        csi = lambda c: c["csi"]
        dcsi = lambda xs: (lambda a, b: None if a is None or b is None else a - b)(csi(rough(xs, "lvl")), csi(rough(xs, "pers")))
        lo2, hi2 = boot(by_day, dcsi)
        cr = rough(R, "lvl")
        rough_t = {"fixed": cr, "old_card": rough(R, "old"), "like_yesterday": rough(R, "pers"), "csi_difference": [round(dcsi(R), 3), lo2, hi2],
                   "passes": cr["hit_rate"] is not None and cr["hit_rate"] >= 0.70 and hi2 > 0}
        dgo = lambda xs, key: contingency([(x["true"] == 2, x[key] == 2) for x in xs])
        cd = dgo(R, "lvl")
        bd = {d: [(x["true"] == 2, x["lvl"] == 2) for x in xs] for d, xs in by_day.items()}
        ci = boot_rate(bd)
        t2["leads"][str(L)] = {"n": len(R), "days": len(by_day), "wave_height": wave, "rough_warnings": rough_t,
                               "dont_go_out": {"fixed": cd, "hit_rate_interval": list(ci), "old_card": dgo(R, "old"), "like_yesterday": dgo(R, "pers"),
                                               "passes": safety_pass(cd, ci)}}
    t2["rough_passes"] = all(t2["leads"][k]["rough_warnings"]["passes"] for k in ("1", "2"))
    t2["dont_go_out_passes"] = all(t2["leads"][k]["dont_go_out"]["passes"] for k in ("1", "2"))
    rep["test2_full_card_2026"] = t2
    rep["card_switches"] = t1["passes"] and t2["rough_passes"] and t2["dont_go_out_passes"]
    out = ROOT / "reports/experiments/sea_fix_v2.json"
    out.write_text(json.dumps(rep, indent=1)); print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
