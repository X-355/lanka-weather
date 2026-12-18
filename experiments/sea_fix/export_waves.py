"""Export the tested wave correction (sea fix v1, method D: per-point quantile map of the default wave forecast to ERA5,
tuned 15 Nov 2025 - 31 May 2026; passed its test on Jun-Dec 2026, see RESULT.md) for the site's sea card:
site/data/sea_wave_corr.json. Leads 1 and 2 as tested; "today" uses the model's own wave for today, mapped the same way
on the same months (same method, not separately tested)."""
import csv, gzip, json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
num = lambda x: float(x) if x not in ("", None) else None
LO, HI = "2025-11-15", "2026-05-31"
V1 = list(csv.DictReader(gzip.open(ROOT / "experiments/sea_fix/data/sea_daily.csv.gz", "rt")))
truth = {(r["point"], r["date"]): num(r["truth_wave"]) for r in V1}
V2 = list(csv.DictReader(gzip.open(ROOT / "experiments/sea_fix_v2/data/v2_daily.csv.gz", "rt")))
def q(xs, k): return xs[min(len(xs) - 1, max(0, round(k * (len(xs) - 1))))]
def qmap(pairs):
    fs = sorted(f for f, _ in pairs); ts = sorted(t for _, t in pairs)
    return {"f": [round(q(fs, k / 100), 3) for k in range(101)], "t": [round(q(ts, k / 100), 3) for k in range(101)], "n": len(pairs)}
out = {"source": "experiments/sea_fix (method D, RESULT.md)", "tuning": [LO, HI], "maps": {"d1": {}, "d2": {}, "today": {}},
       "record": {"mae_corrected_m": 0.116, "mae_raw_m": 0.242, "mae_like_yesterday_m": 0.129, "test": ["2026-06-01", "2026-12-15"]}}
points = sorted({r["point"] for r in V1})
for p in points:
    for L in (1, 2):
        pr = [(num(r[f"wave_default_d{L}"]), num(r["truth_wave"])) for r in V1 if r["point"] == p and LO <= r["date"] <= HI
              and num(r[f"wave_default_d{L}"]) is not None and num(r["truth_wave"]) is not None]
        out["maps"][f"d{L}"][p] = qmap(pr)
    pr = [(num(r["wave_today"]), truth.get((p, r["date"]))) for r in V2 if r["point"] == p and LO <= r["date"] <= HI
          and num(r["wave_today"]) is not None and truth.get((p, r["date"])) is not None]
    out["maps"]["today"][p] = qmap(pr)
(ROOT / "site/data/sea_wave_corr.json").write_text(json.dumps(out, separators=(",", ":")))
print({L: {p: m["n"] for p, m in out["maps"][L].items()} for L in out["maps"]})
