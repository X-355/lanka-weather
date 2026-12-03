"""Landslide rain watch: the chance that tomorrow's rain reaches the amounts at which NBRO issues landslide warnings.

NBRO (National Building Research Organisation) issues its landslide early warnings from rain in the past 24 hours:
    Level 1 (yellow, watch)                > 75 mm
    Level 2 (amber, be ready to evacuate)  > 100 mm
    Level 3 (red, evacuate)                > 150 mm
This module forecasts, the evening before, the chance that a district point's day total reaches each amount, so
people in the landslide-prone districts can see it coming. It is a rain forecast, not a landslide forecast: NBRO's
warnings (by division, using its gauges and site knowledge) are the official ones.

Method: the same hybrid as the heavy-rain forecast (hybrid.py), fitted per amount: logistic regression on the Weather
Lab ≥ 50 mm chance (log-odds) and log1p of each of the five professional day-ahead forecasts. All 25 district
points are used for fitting and testing (more events); the site shows the landslide-prone districts.

Rule, fixed before any result was seen (same as the rain amounts): a level is shown only if, on the later half of
the professional-forecast period (days the fit never saw),
  1. its Brier skill against the calendar odds has a 95% range above 0 (whole days resampled), and
  2. it ranks days with that much NASA IMERG satellite rain better than chance (AUC 95% range above 0.5), and
  3. the test half has at least 20 such days in ERA5 (fewer is too few to judge).
A level that fails is not shown as a chance; the site then says how many of the five professional forecasts
reach that amount, as plain information.

Writes models/landslide.json, models/climatology_<T>.csv (T = 75, 100, 150) and reports/landslide.json.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from . import hybrid, verify
from .config import MODELS, REPORTS, load_config
from .metrics import reliability, scores

log = logging.getLogger(__name__)
LEVELS = {75: "Level 1 (yellow)", 100: "Level 2 (amber)", 150: "Level 3 (red)"}
# Districts NBRO lists for landslide warnings (its landslide hazard zonation covers these).
PRONE = ["badulla", "colombo", "galle", "gampaha", "kalutara", "kandy", "kegalle", "kurunegala", "matale", "matara",
         "monaragala", "nuwara_eliya", "ratnapura"]
MIN_EVENTS = 20
MIN_CLIM = 1e-4


def X(df: pd.DataFrame, pcol: str) -> np.ndarray:
    return np.c_[hybrid._logit(df[pcol]), *[hybrid._lg(df[c]) for c in hybrid.NWP]]


def _fit(df, pcol, y) -> LogisticRegression:
    return LogisticRegression(C=1.0, max_iter=2000).fit(X(df, pcol), df[y].astype(int))


def run() -> dict:
    from .features import build
    from .fetch import load_history
    from .train import climatology_table
    cfg = load_config()
    d = pd.read_parquet(REPORTS / "test_predictions.parquet")
    hist = build(load_history())
    hist = hist[hist["y_amount"].notna()].copy()
    train = hist[hist["target_date"] <= pd.Timestamp(cfg["split"]["train_end"])]
    for T in LEVELS:
        hist[f"y_{T}"] = (hist["y_amount"] >= T).astype(float)
        train = train.assign(**{f"y_{T}": (train["y_amount"] >= T).astype(float)})
        d[f"y_{T}"] = (d["y_amount"] >= T).astype(float)
        clim = climatology_table(train, f"y_{T}").rename(columns={"p": f"p_clim_{T}"})
        d["doy"] = d["target_date"].dt.day_of_year
        d = d.merge(clim, on=["town", "doy"], how="left").drop(columns=["doy"])
        d[f"p_clim_{T}"] = d[f"p_clim_{T}"].clip(lower=MIN_CLIM)
    era = d.dropna(subset=hybrid.NWP + ["p_heavy", "y_amount"]).copy()
    days = np.sort(era["target_date"].unique()); cut = days[len(days) // 2]
    first, late = era[era["target_date"] < cut], era[era["target_date"] >= cut].copy()
    try:
        from . import imerg
        im = imerg.truth()
    except Exception as e:
        log.warning("IMERG unavailable: %s", e)
        im = None
    out = {"rule": __doc__.split("Rule, fixed before any result was seen")[1].split("Writes ")[0].strip(" :\n"),
           "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
           "fit_period": [str(pd.Timestamp(days[0]).date()), str((pd.Timestamp(cut) - pd.Timedelta(days=1)).date())],
           "test_period": [str(pd.Timestamp(cut).date()), str(pd.Timestamp(days[-1]).date())], "levels": {}}
    specs = {}
    for T, name in LEVELS.items():
        y, c = f"y_{T}", f"p_clim_{T}"
        r = {"name": name, "events_fit": int(first[y].sum()), "events_test": int(late[y].sum()),
             "events_test_prone": int(late[late["town"].isin(PRONE)][y].sum())}
        if r["events_fit"] >= 5:
            m = _fit(first, "p_heavy", y)
            late[f"p_{T}"] = m.predict_proba(X(late, "p_heavy"))[:, 1]
            # plain reference: the share of the five professional forecasts at or above T
            late[f"nwp_share_{T}"] = (late[hybrid.NWP] >= T).mean(axis=1)
            fc = {"hybrid": f"p_{T}", "nwp_share": f"nwp_share_{T}"}
            r["scores"] = {n: scores(late[y], late[col], late[c]) for n, col in fc.items()}
            r["bootstrap"] = verify.bootstrap(late, y, c, fc, pairs=[("hybrid", "nwp_share")])
            r["reliability"] = reliability(late[y].to_numpy(float), late[f"p_{T}"].to_numpy(float), bins=5)
            if im is not None:
                try:
                    r["imerg"] = verify.score_against(late, im, float(T), cfg["target"]["heavy_mm"], fc, climcol=c,
                                                      pairs=[("hybrid", "nwp_share")], label=f"NASA IMERG ≥ {T} mm")
                except ValueError as e:   # no such days in part of the satellite record: can't be checked
                    log.warning("≥%d mm: IMERG check impossible (%s)", T, e)
                    r["imerg"] = {"error": "too few satellite days at this amount to check"}
            # warnings in plain terms: when the chance is ≥ 30%, how often did it happen, and how many were caught
            w = late[f"p_{T}"] >= 0.3
            hit = int((w & (late[y] == 1)).sum())
            r["at_30pct"] = {"warned": int(w.sum()), "hits": hit, "false_alarms": int(w.sum()) - hit,
                             "missed": int(late[y].sum()) - hit, "events": int(late[y].sum())}
            specs[str(T)] = {"inputs": ["logit_p_heavy"] + [f"log1p_{c[4:]}" for c in hybrid.NWP],
                             "coef": [round(float(v), 6) for v in _fit(era, "p_heavy", y).coef_[0]],
                             "intercept": round(float(_fit(era, "p_heavy", y).intercept_[0]), 6)}
        sk = ((r.get("bootstrap") or {}).get("skill") or {}).get("hybrid")
        auc = ((((r.get("imerg") or {}).get("ranking") or {}).get("auc") or {}).get("hybrid"))
        ok1, ok2, ok3 = bool(sk and sk["lo"] > 0), bool(auc and auc.get("lo", 0) > 0.5), r["events_test"] >= MIN_EVENTS
        r["decision"] = {"skill_ok": ok1, "imerg_ok": ok2, "enough_events": ok3, "show": ok1 and ok2 and ok3}
        out["levels"][str(T)] = r
        log.info("≥%d mm: %s", T, r["decision"])
    MODELS.mkdir(exist_ok=True)
    for T in LEVELS:
        climatology_table(hist, f"y_{T}").to_csv(MODELS / f"climatology_{T}.csv", index=False)
    (MODELS / "landslide.json").write_text(json.dumps({"specs": specs, "prone": PRONE,
        "show": {k: v["decision"]["show"] for k, v in out["levels"].items()}}, indent=1))
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / "landslide.json").write_text(json.dumps(out, indent=1, default=float))
    return out


# ----------------------------------------------------------------------------- live use

def load() -> dict | None:
    p = MODELS / "landslide.json"
    return json.loads(p.read_text()) if p.exists() else None


def add(today: pd.DataFrame, L: dict | None) -> pd.DataFrame:
    """Adds p_75, p_100, p_150 (NaN where a level isn't shown or inputs are missing) and nwp_n_<T> (how many of
    the professional forecasts reach T). Needs p_base_heavy, p_heavy and the nwp_* columns."""
    today = today.copy()
    for T in LEVELS:
        today[f"p_{T}"] = np.nan
        today[f"nwp_n_{T}"] = (today.reindex(columns=hybrid.NWP) >= T).sum(axis=1).where(
            today.reindex(columns=hybrid.NWP).notna().any(axis=1))
    if L is None:
        return today
    base = today["p_base_heavy"] if "p_base_heavy" in today else today["p_heavy"]
    nw = today.reindex(columns=hybrid.NWP)
    ok = nw.notna().all(axis=1).to_numpy()
    prev = today["p_heavy"].to_numpy(float)
    for T in LEVELS:
        s = L["specs"].get(str(T))
        if s is None or not L["show"].get(str(T)):
            continue
        z = s["intercept"] + s["coef"][0] * hybrid._logit(base) + sum(
            k * hybrid._lg(nw[c]) for k, c in zip(s["coef"][1:], hybrid.NWP))
        p = np.where(ok, 1 / (1 + np.exp(-np.asarray(z, float))), np.nan)
        p = np.minimum(p, prev)              # ≥ 150 can't be likelier than ≥ 100, nor ≥ 75 than ≥ 50
        today[f"p_{T}"] = p
        prev = np.where(np.isnan(p), prev, p)
    return today
