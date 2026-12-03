"""Experiment: is the 5-model hybrid as good as the old 3-model one for HEAVY rain (≥ 50 mm)?

AIFS and GEM were added to the hybrid after a test on the ≥ 1 mm forecast. The heavy-rain forecast uses the same
five models but was not tested separately. Heavy days are rare (about 1 in 90 district-days), so a test can easily
come out unclear; this one is set up to catch real harm.

Rules, fixed before running:
- Data: the backtest predictions (reports/test_predictions.parquet: Weather Lab's evaluation-model chance of
  ≥ 50 mm on unseen years, the ERA5 outcome, the five professional forecasts).
- Identical rows for both: district-days where all five professional forecasts exist.
- Strict forward split by day: both hybrids fitted on the first half of the days, scored on the second half only.
  Same fitting as the live hybrid (logistic on Weather Lab's log-odds plus log1p of each model's rain).
- Calendar odds: from 2018-and-earlier history only (same as the main model).
- Decision: the heavy forecast switches back to 3 models only if the 5-model one is clearly worse on the test half:
    1. its Brier skill gain over the 3-model one has a 95% range entirely below zero (whole days resampled), or
    2. against NASA IMERG satellite rain ≥ 50 mm, its ranking (AUC) gain has a 95% range entirely below zero.
  Otherwise the 5-model hybrid stays (no evidence of harm). Warning hit rates (CSI at 20% and 30%) are
  reported for information, not used in the decision.

Usage:  python experiments/heavy_models.py   (writes reports/experiments/heavy_models.json)
"""
from __future__ import annotations

import json
import logging
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from lankaweather import verify  # noqa: E402
from lankaweather.config import load_config  # noqa: E402
from lankaweather.metrics import scores  # noqa: E402

log = logging.getLogger("heavy_models")
FIVE = ["nwp_ecmwf_ifs025", "nwp_gfs_seamless", "nwp_icon_seamless", "nwp_ecmwf_aifs025_single", "nwp_gem_global"]
THREE = FIVE[:3]
REPORT = ROOT / "reports" / "experiments" / "heavy_models.json"
EPS = 1e-4


def X(df, models):
    p = df["p_heavy"].clip(EPS, 1 - EPS)
    return np.c_[np.log(p / (1 - p)), *[np.log1p(df[c].clip(lower=0)) for c in models]]


def csi(y, p, thr):
    w = p >= thr; h = int((w & y).sum()); m = int((~w & y).sum()); f = int((w & ~y).sum())
    return {"hits": h, "misses": m, "false_alarms": f, "csi": round(h / (h + m + f), 3) if h + m + f else None}


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    cfg = load_config()
    from lankaweather.features import build
    from lankaweather.fetch import load_history
    from lankaweather.train import climatology_table
    d = pd.read_parquet(ROOT / "reports" / "test_predictions.parquet")
    feat = build(load_history())
    hist = feat[(feat["target_date"] <= pd.Timestamp(cfg["split"]["train_end"])) & feat["y_heavy"].notna()]
    clim = climatology_table(hist, "y_heavy").rename(columns={"p": "p_clim_heavy"})
    d["doy"] = d["target_date"].dt.day_of_year
    d = d.merge(clim, on=["town", "doy"], how="left").drop(columns=["doy"])
    d["p_clim_heavy"] = d["p_clim_heavy"].clip(lower=1e-3)
    d = d.dropna(subset=FIVE + ["y_heavy", "p_heavy"]).copy()
    days = np.sort(d["target_date"].unique()); cut = days[len(days) // 2]
    first, late = d[d["target_date"] < cut], d[d["target_date"] >= cut].copy()
    y1 = first["y_heavy"].astype(int)
    for name, models in (("five", FIVE), ("three", THREE)):
        m = LogisticRegression(C=1.0, max_iter=1000).fit(X(first, models), y1)
        late[f"p_{name}"] = m.predict_proba(X(late, models))[:, 1]
    fc = {"five": "p_five", "three": "p_three", "weather_lab": "p_heavy"}
    out = {"rule": __doc__.split("Rules, fixed before running:")[1].split("Usage:")[0].strip(),
           "rows": len(d), "fit_period": [str(pd.Timestamp(days[0]).date()), str((pd.Timestamp(cut) - pd.Timedelta(days=1)).date())],
           "test_period": [str(pd.Timestamp(cut).date()), str(pd.Timestamp(days[-1]).date())],
           "heavy_days_fit": int(first["y_heavy"].sum()), "heavy_days_test": int(late["y_heavy"].sum()), "test_rows": len(late),
           "scores": {n: scores(late["y_heavy"], late[c], late["p_clim_heavy"]) for n, c in fc.items()},
           "bootstrap": verify.bootstrap(late, "y_heavy", "p_clim_heavy", fc, pairs=[("five", "three")]),
           "csi": {n: {str(t): csi(late["y_heavy"].astype(bool).to_numpy(), late[c].to_numpy(), t) for t in (0.2, 0.3)} for n, c in fc.items()}}
    try:
        from lankaweather import imerg
        out["imerg"] = verify.score_against(late, imerg.truth(), 50.0, 50.0, fc, climcol="p_clim_heavy",
                                            pairs=[("five", "three")], label="NASA IMERG ≥ 50 mm")
    except Exception as e:
        log.warning("IMERG check failed: %s", e)
        out["imerg"] = None
    g = out["bootstrap"]["diff"].get("five - three") or {}
    a = (((out.get("imerg") or {}).get("ranking") or {}).get("diff") or {}).get("five - three") or {}
    worse1 = g.get("hi") is not None and g["hi"] < 0
    worse2 = a.get("hi") is not None and a["hi"] < 0
    out["decision"] = {"brier_clearly_worse": worse1, "imerg_clearly_worse": worse2,
                       "heavy_uses": "three" if (worse1 or worse2) else "five"}
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(out, indent=1, default=float))
    print(json.dumps({k: out[k] for k in ("test_period", "heavy_days_test", "decision")}, indent=1))
    print(json.dumps(out["bootstrap"], indent=1))
    if out.get("imerg"): print(json.dumps(out["imerg"].get("ranking"), indent=1))
    print(json.dumps(out["csi"], indent=1))


if __name__ == "__main__":
    main()
