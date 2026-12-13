"""Live-input audit: does the nightly forecast get the inputs the tests assumed?

The model was trained and tested on ERA5 for "today and the days before". At 18:05 ERA5 isn't out yet (it runs ~5 days
behind), so the live forecast reads the same variables from Open-Meteo's forecast service, and today's evening hours are
still a forecast. This replays every saved evening forecast whose issue day ERA5 now covers: same model version, same
professional-forecast numbers, but ERA5 inputs (what the tests used). The difference is what the live inputs cost or gain.

    python experiments/live_input_audit.py      # -> reports/experiments/live_input_audit.json
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from lankaweather import hybrid  # noqa: E402
from lankaweather.config import load_config  # noqa: E402
from lankaweather.features import build  # noqa: E402
from lankaweather.fetch import load_history  # noqa: E402
from sklearn.metrics import roc_auc_score as _auc  # noqa: E402

OUT = ROOT / "reports/experiments/live_input_audit.json"


def at_version(version: str) -> tuple[dict, lgb.Booster, dict | None]:
    """The model files as they were when `version` was trained (from git history)."""
    stamp = version.split("+")[-1]
    log = subprocess.run(["git", "log", "--format=%H %s", "--", "models/metadata.json"], cwd=ROOT,
                         capture_output=True, text=True, check=True).stdout.splitlines()
    for line in log:
        h = line.split()[0]
        meta = json.loads(subprocess.run(["git", "show", f"{h}:models/metadata.json"], cwd=ROOT,
                                         capture_output=True, text=True, check=True).stdout)
        if meta.get("version", "").endswith(stamp):
            rain = lgb.Booster(model_str=subprocess.run(["git", "show", f"{h}:models/rain.txt"], cwd=ROOT,
                                                        capture_output=True, text=True, check=True).stdout)
            hy = subprocess.run(["git", "show", f"{h}:models/hybrid.json"], cwd=ROOT, capture_output=True, text=True)
            return meta, rain, (json.loads(hy.stdout) if hy.returncode == 0 else None)
    raise LookupError(version)


def brier(p, y):
    return float(np.mean((np.asarray(p) - np.asarray(y)) ** 2))


def main() -> dict:
    cfg = load_config()
    led = pd.read_csv(ROOT / "predictions/ledger.csv")
    led = led[(led["issue_slot"] == "evening") & led["model_version"].notna()].copy()
    hist = load_history()
    last = hist.groupby("town")["date"].max().min()
    led["issue_date"] = pd.to_datetime(led["issue_date"])
    led = led[led["issue_date"] <= last]
    rows = []
    for (ver, day), g in led.groupby(["model_version", "issue_date"]):
        meta, rain, spec = at_version(ver)
        h = hist[(hist["date"] > day - pd.Timedelta(days=45)) & (hist["date"] <= day) & hist["town"].isin(meta["towns"])]
        feat = build(h)
        today = feat[feat["date"] == day].copy()
        today["p_replay"] = rain.predict(today.reindex(columns=meta["features"]))
        m = g.merge(today[["town", "p_replay", "precip"]], on="town", how="inner")
        # the hybrid with the same professional-forecast numbers that were used that night
        if spec is not None:
            args = [m[c] if c in m else None for c in hybrid.NWP]
            m["p_hybrid_replay"] = hybrid.apply(spec["rain"], m["p_replay"], *args)
        m["model_version"] = ver
        rows.append(m)
    d = pd.concat(rows, ignore_index=True)
    d["p_base"] = d["p_base"].fillna(d["p_rain"])     # before the hybrid, p_rain was the model alone
    d["d_model"] = d["p_base"] - d["p_replay"]
    hyb = d[d["method"] == "hybrid"].dropna(subset=["p_hybrid_replay"])
    out = {
        "what": "Saved evening forecasts replayed with ERA5 inputs (what the tests used), same model version and same "
                "professional-forecast numbers. Live minus replay = what the live inputs change.",
        "issue_days": [str(d["issue_date"].min().date()), str(d["issue_date"].max().date())],
        "n": int(len(d)), "n_hybrid": int(len(hyb)),
        "model_alone": {"mean_abs_diff": round(float(d["d_model"].abs().mean()), 3),
                        "mean_diff_live_minus_replay": round(float(d["d_model"].mean()), 3),
                        "share_diff_over_10pts": round(float((d["d_model"].abs() > 0.10).mean()), 2),
                        "share_diff_over_20pts": round(float((d["d_model"].abs() > 0.20).mean()), 2)},
    }
    if len(hyb):
        dh = hyb["p_rain"] - hyb["p_hybrid_replay"]
        out["hybrid_published"] = {"mean_abs_diff": round(float(dh.abs().mean()), 3),
                                   "mean_diff_live_minus_replay": round(float(dh.mean()), 3),
                                   "share_diff_over_10pts": round(float((dh.abs() > 0.10).mean()), 2)}
    # Scores where the outcome is known (NASA IMERG; ERA5 where final). Small sample: direction only.
    for src, col in (("imerg", "obs_imerg"), ("era5", "obs_precip")):
        s = d.dropna(subset=[col])
        if len(s) < 25:
            continue
        y = (s[col] >= cfg["target"]["rain_mm"]).astype(int)
        sc = {"n": int(len(s)), "rain_days": int(y.sum()),
              "brier_model_live": round(brier(s["p_base"], y), 4), "brier_model_replay": round(brier(s["p_replay"], y), 4)}
        if 0 < y.sum() < len(y):
            sc["auc_model_live"] = round(float(_auc(y, s["p_base"])), 3)
            sc["auc_model_replay"] = round(float(_auc(y, s["p_replay"])), 3)
        sh = s[s["method"] == "hybrid"].dropna(subset=["p_hybrid_replay"])
        if len(sh) >= 25:
            yh = (sh[col] >= cfg["target"]["rain_mm"]).astype(int)
            sc["brier_hybrid_live"] = round(brier(sh["p_rain"], yh), 4)
            sc["brier_hybrid_replay"] = round(brier(sh["p_hybrid_replay"], yh), 4)
            sc["n_hybrid"] = int(len(sh))
        out[f"scored_{src}"] = sc
    # Which input differs most: today's rain live (forecast service) vs ERA5
    if "obs_precip" in d:
        pass
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1))
    return out


if __name__ == "__main__":
    print(json.dumps(main(), indent=1))
