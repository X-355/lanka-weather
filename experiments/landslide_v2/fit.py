"""Landslide test v2: fit and freeze models 1 and 2, and run model 1's "already seen" re-run (RULES.md).

  python experiments/landslide_v2/fit.py seen     # model 1 fitted on 2018–2022, scored on 2023 – Nov 2026 (decides nothing)
  python experiments/landslide_v2/fit.py freeze   # models 1 and 2 fitted on their full periods, frozen to model.json

Both: logistic regression, L2, C = 1, inputs standardised on the fitting days (scikit-learn defaults otherwise).
Unknown days are left out; each day of a landslide window enters as a landslide day with weight 1 / window length.
"""
from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
from datetime import date, datetime, timezone

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, ROOT)
sys.path.insert(0, HERE)
from lankaweather import lsv2_features as F   # noqa: E402
import scoring as S                            # noqa: E402

OUT_DIR = f"{ROOT}/data/landslide_v2_record"
MODEL1 = {"name": "model_1", "fit": ("2018-01-01", "2026-11-30"), "forecast": False}
MODEL2 = {"name": "model_2", "fit": ("2024-04-01", "2026-11-30"), "forecast": True}
SEEN = {"fit": ("2018-01-01", "2022-12-31"), "score": ("2023-01-01", "2026-11-30")}


def features(forecast: bool) -> list[str]:
    dists = F.DISTRICTS
    return F.FEAT_RAIN + (["l_fc"] if forecast else []) + ["sin", "cos"] + [f"dist_{d}" for d in dists[1:]]


def design(tab: pd.DataFrame) -> pd.DataFrame:
    for d in F.DISTRICTS[1:]:
        tab[f"dist_{d}"] = (tab.district == d).astype(float)
    return tab


def training_rows(tab: pd.DataFrame, cols: list[str], start: str, end: str) -> pd.DataFrame:
    t = S.truth()[["date", "district", "label", "window"]]
    t["label"] = t.label.astype(int)
    df = tab[(tab.date >= start) & (tab.date <= end)].merge(t, on=["date", "district"], how="inner")
    df = df[df.label >= 0].dropna(subset=cols).copy()
    wl = df[df.window != ""].groupby("window").size()
    df["w"] = 1.0
    m = df.window != ""
    df.loc[m, "w"] = 1.0 / df.loc[m, "window"].map(wl)
    return df


def fit(df: pd.DataFrame, cols: list[str]):
    sc = StandardScaler().fit(df[cols])
    m = LogisticRegression(C=1.0, max_iter=5000).fit(sc.transform(df[cols]), df.label, sample_weight=df.w)
    return sc, m


def predict(sc, m, tab: pd.DataFrame, cols: list[str]) -> np.ndarray:
    ok = tab[cols].notna().all(axis=1).values
    p = np.full(len(tab), np.nan)
    if ok.any():
        p[ok] = m.predict_proba(sc.transform(tab.loc[ok, cols]))[:, 1]
    return p


def frozen(spec: dict, sc, m, cols: list[str], df: pd.DataFrame) -> dict:
    return {"name": spec["name"], "features": cols, "fit_period": list(spec["fit"]),
            "n_rows": int(len(df)), "n_landslide_days_weighted": float((df.label * df.w).sum()),
            "scaler_mean": sc.mean_.tolist(), "scaler_scale": sc.scale_.tolist(),
            "coef": m.coef_[0].tolist(), "intercept": float(m.intercept_[0]),
            "sklearn_check": {"C": 1.0, "penalty": "l2", "solver": m.solver}}


def git_head() -> str:
    try:
        return subprocess.check_output(["git", "-C", ROOT, "rev-parse", "HEAD"], text=True).strip()
    except Exception:
        return "unknown"


def sha(path: str) -> str:
    return hashlib.sha256(open(path, "rb").read()).hexdigest()


def run_seen():
    cols = features(False)
    tab = design(F.table(date(2018, 1, 1), date(2026, 11, 30), with_forecast=False))
    df = training_rows(tab, cols, *SEEN["fit"])
    sc, m = fit(df, cols)
    te = tab[(tab.date >= SEEN["score"][0]) & (tab.date <= SEEN["score"][1])].copy()
    te["p"] = predict(sc, m, te, cols)
    res = S.score(te[["date", "district", "p"]])
    res["label"] = ("ALREADY SEEN re-run of model 1 (RULES.md 'Before freezing', check 4): fitted on 2018–2022, scored on "
                    "2023 – Nov 2026, days looked at before in Part A. Decides nothing.")
    res["fit"] = {"period": list(SEEN["fit"]), "n_rows": int(len(df)), "n_landslide_days_weighted": float((df.label * df.w).sum()),
                  "coef": dict(zip(cols, m.coef_[0].round(4).tolist()))}
    res["code_commit"] = git_head()
    os.makedirs(f"{ROOT}/reports/experiments", exist_ok=True)
    S.dump(res, f"{ROOT}/reports/experiments/landslide_v2_already_seen.json")
    return res


def run_freeze():
    out = {"rules": "experiments/landslide_v2/RULES.md (approved 21 Dec 2026 20:44 Sri Lanka time)",
           "frozen_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"), "code_commit": git_head(),
           "district_cells_sha256": sha(f"{ROOT}/experiments/landslide_v2/district_cells.json"),
           "truth_sha256": sha(f"{ROOT}/data/landslide_events/v2_district_truth.csv"),
           "districts": F.DISTRICTS, "models": {}}
    for spec in (MODEL1, MODEL2):
        cols = features(spec["forecast"])
        start = date.fromisoformat(spec["fit"][0])
        tab = design(F.table(start, date.fromisoformat(spec["fit"][1]), with_forecast=spec["forecast"]))
        df = training_rows(tab, cols, *spec["fit"])
        sc, m = fit(df, cols)
        out["models"][spec["name"]] = frozen(spec, sc, m, cols, df)
    os.makedirs(OUT_DIR, exist_ok=True)
    path = f"{OUT_DIR}/model.json"
    if os.path.exists(path):
        raise SystemExit("model.json already exists: the models are frozen and are never refitted (RULES.md)")
    json.dump(out, open(path, "w"), indent=1)
    return out


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else ""
    if what == "seen":
        r = run_seen()
        print(json.dumps({k: r[k] for k in ("n_landslide_units", "auc_step_model", "auc_step_nbri", "auc_diff_95",
                                            "hit_model", "hit_nbri", "hit_diff_95", "brier_skill", "brier_skill_95")}, indent=1))
    elif what == "freeze":
        o = run_freeze()
        print({k: (v["n_rows"], v["n_landslide_days_weighted"]) for k, v in o["models"].items()})
    else:
        print(__doc__)
