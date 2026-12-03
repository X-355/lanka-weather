"""Hybrid forecast: the Weather Lab model's probability corrected with professional forecast rain.

Model output statistics (MOS), the way forecast offices post-process physics models: a small logistic regression
on [logit(Weather Lab probability), log1p(rain) of each professional model in config.yaml nwp.models].
ECMWF IFS is always first; GFS and ICON are the original pair; any further models (added Dec 2026 after
experiments/more_models.py) only enter the fit on days where they have a forecast.

Honesty rules:
- The Weather Lab probabilities used to fit the hybrid come from the *evaluation* model (trained on data up to
  the end of the validation years), so on the NWP era (2024+) they are genuinely out of sample.
- Headline scores use a strict forward split inside the NWP era: fit on the first half, score on the second.
- For independent truths (rain gauges, NASA IMERG) that only overlap part of the era, out-of-fold predictions
  from a 2-fold blocked split are also kept. Each half is predicted by a model fitted on the other half only.
- "ECMWF calibrated" is ECMWF's own rain turned into a probability by the same kind of fit, so ECMWF is compared
  probability against probability, not as a yes/no forecast.
"""
from __future__ import annotations

import json
import logging

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from .config import MODELS, load_config

log = logging.getLogger(__name__)

NWP = [f"nwp_{m}" for m in load_config()["nwp"]["models"]]
ECMWF = "nwp_ecmwf_ifs025"
BASE3 = ["nwp_ecmwf_ifs025", "nwp_gfs_seamless", "nwp_icon_seamless"]
EXTRA = [c for c in NWP if c not in BASE3]   # models that must be present for a row to be used (no fallback)
# Saved hybrids from before Dec 2026 name their inputs by short names.
LEGACY = {"log1p_ecmwf": "nwp_ecmwf_ifs025", "log1p_gfs": "nwp_gfs_seamless", "log1p_icon": "nwp_icon_seamless"}
EPS = 1e-4


def _logit(p):
    p = np.clip(np.asarray(p, dtype=float), EPS, 1 - EPS)
    return np.log(p / (1 - p))


def _lg(x):
    return np.log1p(np.clip(np.asarray(x, dtype=float), 0, None))


def design(df: pd.DataFrame, pcol: str | None) -> np.ndarray:
    """Feature matrix. pcol=None gives the ECMWF-only calibration (no Weather Lab input)."""
    if pcol is None:
        return np.c_[_lg(df[ECMWF])]
    e = df[ECMWF]
    # A missing GFS/ICON value falls back to ECMWF's, so one late model never blocks the hybrid.
    return np.c_[_logit(df[pcol]), *[_lg(df[c].fillna(e)) for c in NWP]]


def fit(df: pd.DataFrame, pcol: str | None, target: str) -> LogisticRegression:
    return LogisticRegression(C=1.0, max_iter=1000).fit(design(df, pcol), df[target].astype(int))


def to_dict(m: LogisticRegression, pcol: str | None) -> dict:
    return {"inputs": ["logit_p"] + [f"log1p_{c[4:]}" for c in NWP] if pcol else ["log1p_ecmwf"],
            "coef": [round(float(c), 6) for c in m.coef_[0]], "intercept": round(float(m.intercept_[0]), 6)}


def apply(spec: dict, p_base, *nwp) -> np.ndarray:
    """Use a saved hybrid with plain arrays (live forecasts); nwp arrays in hybrid.NWP order.
    NaN ECMWF → NaN result (caller falls back to Weather Lab alone). A missing GFS/ICON falls back to ECMWF;
    a missing newer model (EXTRA) also gives NaN, because the hybrid was never fitted without it."""
    vals = {c: (None if v is None else np.asarray(v, dtype=float)) for c, v in zip(NWP, nwp)}
    e = vals[ECMWF]
    if len(spec["coef"]) == 1:
        z = spec["intercept"] + spec["coef"][0] * _lg(e)
        bad = np.isnan(e)
    else:
        cols, bad = [_logit(p_base)], np.isnan(e)
        for name in spec["inputs"][1:]:
            c = LEGACY.get(name, "nwp_" + name.removeprefix("log1p_"))
            v = vals.get(c)
            if c in BASE3:
                v = e if v is None else np.where(np.isnan(v), e, v)
            else:
                v = np.full_like(e, np.nan) if v is None else v
                bad = bad | np.isnan(v)
            cols.append(_lg(v))
        z = spec["intercept"] + np.c_[tuple(cols)] @ np.asarray(spec["coef"])
    out = 1 / (1 + np.exp(-z))
    return np.where(bad, np.nan, out)


def nwp_era(test: pd.DataFrame) -> pd.DataFrame:
    """Rows the hybrid can learn from: ECMWF present, and every newer model present (they have no fallback)."""
    return test.dropna(subset=[ECMWF] + [c for c in EXTRA if c in test]).copy()


def evaluate(test: pd.DataFrame) -> tuple[dict | None, pd.DataFrame | None]:
    """Forward-split headline + 2-fold out-of-fold columns. Returns (summary, frame with new columns)."""
    d = nwp_era(test)
    if len(d) < 2000 or d["target_date"].nunique() < 120:
        return None, None
    days = np.sort(d["target_date"].unique())
    cut = days[len(days) // 2]
    first = d["target_date"] < cut
    specs = {"p_hybrid": ("p_rain", "y_rain"), "p_hybrid_heavy": ("p_heavy", "y_heavy"),
             "p_ecmwf_cal": (None, "y_rain"), "p_ecmwf_cal_heavy": (None, "y_heavy")}
    for col, (pcol, target) in specs.items():
        # forward: fit on first half, predict second half only
        m = fit(d[first], pcol, target)
        d.loc[~first, col] = m.predict_proba(design(d[~first], pcol))[:, 1]
        # out-of-fold: each half predicted by the model fitted on the other half
        oof = np.empty(len(d))
        for tr in (first, ~first):
            mm = fit(d[tr], pcol, target)
            oof[~tr.to_numpy()] = mm.predict_proba(design(d[~tr], pcol))[:, 1]
        d[col + "_oof"] = oof
    summary = {"fit_period": [str(pd.Timestamp(days[0]).date()), str((pd.Timestamp(cut) - pd.Timedelta(days=1)).date())],
               "test_period": [str(pd.Timestamp(cut).date()), str(pd.Timestamp(days[-1]).date())],
               "n_fit": int(first.sum()), "n_test": int((~first).sum())}
    return summary, d


def fit_production(test: pd.DataFrame) -> dict | None:
    """Fit on the whole NWP era (evaluation-model probabilities) and save for live use."""
    d = nwp_era(test)
    if len(d) < 2000:
        return None
    out = {"rain": to_dict(fit(d, "p_rain", "y_rain"), "p_rain"),
           "heavy": to_dict(fit(d, "p_heavy", "y_heavy"), "p_heavy"),
           **fallback3(test),
           "ecmwf_cal_rain": to_dict(fit(d, None, "y_rain"), None),
           "fit_period": [str(d["target_date"].min().date()), str(d["target_date"].max().date())], "n": int(len(d))}
    MODELS.mkdir(exist_ok=True)
    (MODELS / "hybrid.json").write_text(json.dumps(out, indent=1))
    return out


def fallback3(test: pd.DataFrame) -> dict:
    """The earlier 3-model hybrid (ECMWF, GFS, ICON), kept for nights when a newer model (AIFS, GEM) doesn't arrive
    for a district: losing one model then costs only that model, not all five. Fitted on every day with the three."""
    d = test.dropna(subset=BASE3).copy()
    if len(d) < 2000:
        return {}
    X = lambda df, pcol: np.c_[_logit(df[pcol]), *[_lg(df[c]) for c in BASE3]]
    out = {}
    for key, pcol, y in (("rain3", "p_rain", "y_rain"), ("heavy3", "p_heavy", "y_heavy")):
        m = LogisticRegression(C=1.0, max_iter=1000).fit(X(d, pcol), d[y].astype(int))
        out[key] = {"inputs": ["logit_p"] + [f"log1p_{c[4:]}" for c in BASE3],
                    "coef": [round(float(c), 6) for c in m.coef_[0]], "intercept": round(float(m.intercept_[0]), 6),
                    "fit_period": [str(d["target_date"].min().date()), str(d["target_date"].max().date())]}
    return out


def load_spec() -> dict | None:
    p = MODELS / "hybrid.json"
    return json.loads(p.read_text()) if p.exists() else None
