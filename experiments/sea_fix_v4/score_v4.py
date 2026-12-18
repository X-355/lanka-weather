"""Sea card fix v4: score once, as experiments/sea_fix_v4/RULES.md says (written before the jet data was downloaded).
Uses version 2's helpers and data; writes reports/experiments/sea_fix_v4.json."""
import csv, gzip, importlib.util, json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("v2", ROOT / "experiments/sea_fix_v2/score_v2.py"); v2 = importlib.util.module_from_spec(spec); spec.loader.exec_module(v2)
EAST = {"Arugam Bay", "Batticaloa", "Trincomalee", "Mullaitivu", "Point Pedro"}
WEST = {"Kalpitiya", "Chilaw", "Negombo", "Colombo", "Beruwala"}
SW = lambda d: 5 <= int(d[5:7]) <= 9


def load_jet():
    J = {}
    with gzip.open(ROOT / "experiments/sea_fix_v4/data/jet_daily.csv.gz", "rt") as fh:
        for r in csv.DictReader(fh): J[r["date"]] = {k: v2.num(v) for k, v in r.items() if k != "date"}
    return J


def maps(D, pts, col, days):
    out = {}
    for p in pts:
        pr = [(r[col], r["era5_gust"]) for (pp, d), r in D.items() if pp == p and d in days and r.get(col) is not None and r.get("era5_gust") is not None]
        if len(pr) >= 30: out[p] = v2.qmap(pr)
    return out


class Season:
    """Maps and thresholds for one season, fitted on its tuning days."""
    def __init__(self, D, pts, days):
        self.g = {L: maps(D, pts, f"gust_d{L}", days) for L in (1, 2)}
        self.t = maps(D, pts, "gust_today", days)
        pr = [(self.g[1][p](r["gust_d1"]), r["era5_gust"]) for (p, d), r in D.items() if d in days and p in self.g[1]
              and r.get("gust_d1") is not None and r.get("era5_gust") is not None]
        self.kD = v2.choose_k(pr, 60, 0.75); self.kT = v2.choose_k(pr, 50, 0.80)
        self.D60, self.T50 = 60 * self.kD[0], 50 * self.kT[0]


def main():
    D = v2.load(v2.V2); pts = sorted({p for p, _ in D}); J = load_jet()
    alld = sorted({d for _, d in D})
    rng = lambda lo, hi, f=lambda d: True: {d for d in alld if lo <= d <= hi and f(d)}
    # jet source: day-ahead if the archive has it for most of the tuning period, else today's (fallback in the rules)
    tune = rng("2024-01-19", "2025-05-31")
    have = sum(1 for d in tune if J.get(d, {}).get("jet_d1") is not None) / max(1, len(tune))
    use_ahead = have >= 0.5
    def jet(d, L):
        return J.get(d, {}).get(f"jet_d{L}") if use_ahead else J.get(v2.prev(d, L), {}).get("jet_today")

    def items(S, lo, hi, L, gate=None, only=None):
        out = []
        for (p, d), r in D.items():
            if not (lo <= d <= hi) or (only and p not in only) or p not in S.g[L] or p not in S.t: continue
            tr, f = r.get("era5_gust"), r.get(f"gust_d{L}")
            td = D.get((p, v2.prev(d, L)), {}); today, today_tr = td.get("gust_today"), td.get("era5_gust")
            if None in (tr, f, today, today_tr): continue
            cf, ct = S.g[L][p](f), S.t[p](today)
            warn = cf >= S.D60 or (ct >= S.D60 and cf >= S.T50)
            if gate is not None:
                jv = jet(d, L)
                if jv is None: continue
                warn = warn and jv >= gate
            out.append({"day": d, "ev": tr >= 60, "warn": warn, "old": f >= 60, "pers": today_tr >= 60})
        return out

    def summary(xs, key="warn"):
        by = defaultdict(list)
        for x in xs: by[x["day"]].append((x["ev"], x[key]))
        c = v2.contingency([(x["ev"], x[key]) for x in xs]); ci = v2.boot_rate(by) if c["events"] else (None, None)
        return c, list(ci)

    rep = {"rules": "experiments/sea_fix_v4/RULES.md", "jet_source": "day-ahead 850 hPa (previous-runs)" if use_ahead else "today's 850 hPa (historical-forecast), fallback",
           "jet_day_ahead_coverage_in_tuning": round(have, 3)}
    # ---- Test A: southwest season maps from May-Sep 2024; gate chosen on May-Sep 2024
    SA = Season(D, pts, rng("2024-05-01", "2024-09-30"))
    base = [x for x in items(SA, "2024-05-01", "2024-09-30", 1) if x["ev"] and x["warn"]]
    j_gate, kept = 0, None
    for j in range(60, -1, -1):
        g = [x for x in items(SA, "2024-05-01", "2024-09-30", 1, gate=j) if x["ev"] and x["warn"]]
        if base and len(g) / len(base) >= 0.75: j_gate, kept = j, round(len(g) / len(base), 3); break
    A = {"tuning": ["2024-05-01", "2024-09-30"], "test": ["2025-06-01", "2025-09-30"], "thresholds": {"dont_go_out_gust_kmh": round(SA.D60, 1), "take_care_gust_kmh": round(SA.T50, 1)},
         "jet_gate_kmh": j_gate, "gate_keeps_share_of_2024_catches": kept, "leads": {}}
    for L in (1, 2):
        xs = items(SA, "2025-06-01", "2025-09-30", L, gate=j_gate); c, ci = summary(xs)
        c0, ci0 = summary(items(SA, "2025-06-01", "2025-09-30", L))
        A["leads"][str(L)] = {"n": len(xs), "v4": c, "hit_rate_interval": ci, "v4_no_gate": c0, "old_card": summary(xs, "old")[0],
                              "like_yesterday": summary(xs, "pers")[0], "passes": v2.safety_pass(c, ci)}
    A["passes"] = all(A["leads"][k]["passes"] for k in ("1", "2"))
    # ---- Test B: northeast season maps from Oct 2024 - Apr 2025
    SB = Season(D, pts, rng("2024-10-01", "2025-04-30"))
    B = {"tuning": ["2024-10-01", "2025-04-30"], "test": ["2025-10-01", "2026-01-31"], "thresholds": {"dont_go_out_gust_kmh": round(SB.D60, 1), "take_care_gust_kmh": round(SB.T50, 1)},
         "tuning_events": SB.kD[2], "leads": {}}
    for L in (1, 2):
        xs = items(SB, "2025-10-01", "2026-01-31", L); c, ci = summary(xs)
        B["leads"][str(L)] = {"n": len(xs), "v4": c, "hit_rate_interval": ci, "old_card": summary(xs, "old")[0], "like_yesterday": summary(xs, "pers")[0],
                              "east_north": summary(items(SB, "2025-10-01", "2026-01-31", L, only=EAST))[0],
                              "west": summary(items(SB, "2025-10-01", "2026-01-31", L, only=WEST))[0], "passes": c["events"] > 0 and v2.safety_pass(c, ci)}
    B["passes"] = all(B["leads"][k]["passes"] for k in ("1", "2"))
    rep["testA_2025_sw_monsoon"] = A; rep["testB_ne_season"] = B
    (ROOT / "reports/experiments/sea_fix_v4.json").write_text(json.dumps(rep, indent=1)); print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
