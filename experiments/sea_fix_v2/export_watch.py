"""Export the version 2 gust correction for the site's "Strong wind watch" (site/data/sea_wind_watch.json).
Exactly the settings scored in RESULT.md, Test 2: per coast point quantile maps tuned on 19 Jan 2024 - 31 May 2026
(gust 1 and 2 days ahead, and the model's gust for today), thresholds chosen in that tuning. Nothing is re-tuned here."""
import json
from pathlib import Path
import importlib.util

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("s", ROOT / "experiments/sea_fix_v2/score_v2.py"); s = importlib.util.module_from_spec(spec); spec.loader.exec_module(s)
rep = json.loads((ROOT / "reports/experiments/sea_fix_v2.json").read_text())
G = s.load(s.V2); pts = sorted({p for p, _ in G}); GL, GH = "2024-01-19", "2026-05-31"


def quant(col):
    out = {}
    for p in pts:
        pr = [(r[col], r["era5_gust"]) for (pp, d), r in G.items() if pp == p and GL <= d <= GH and r.get(col) is not None and r.get("era5_gust") is not None]
        fs = sorted(f for f, _ in pr); ts = sorted(t for _, t in pr)
        q = lambda xs, k: xs[min(len(xs) - 1, max(0, round(k * (len(xs) - 1))))]
        out[p] = {"f": [round(q(fs, k / 100), 2) for k in range(101)], "t": [round(q(ts, k / 100), 2) for k in range(101)]}
    return out


t1 = rep["test1_clean_2025_monsoon"]; t2 = rep["test2_full_card_2026"]; th = t2["thresholds"]
out = {"source": "experiments/sea_fix_v2 (RESULT.md)", "tuning": [GL, GH],
       "dont_go_out_gust_kmh": th["dont_go_out"]["gust_kmh"], "take_care_gust_kmh": th["take_care"]["gust_kmh"],
       "maps": {"today": quant("gust_today"), "d1": quant("gust_d1"), "d2": quant("gust_d2")},
       "record": {"clean_2025_monsoon": {"caught_pct": round(100 * t1["leads"]["1"]["fixed"]["hit_rate"]), "events": t1["leads"]["1"]["fixed"]["events"],
                                          "false_alarm_pct": round(100 * t1["leads"]["1"]["fixed"]["false_alarm_share"]),
                                          "old_card_caught_pct": round(100 * t1["leads"]["1"]["old_card"]["hit_rate"])},
                  "false_alarms_still_rough_pct": 73, "false_alarms_calm_pct": 8, "passed": False}}
(ROOT / "site/data/sea_wind_watch.json").write_text(json.dumps(out, separators=(",", ":")))
print(json.dumps({k: v for k, v in out.items() if k != "maps"}, indent=1)); print("points", list(out["maps"]["d1"]))
