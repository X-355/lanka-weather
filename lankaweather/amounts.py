"""How much rain: chances of ≥ 10 mm and ≥ 25 mm, so the site can say light / moderate / heavy / very heavy.

The site's core forecast is the chance of ≥ 1 mm (a "rain day"); the research tracker has ≥ 50 mm. In the
monsoon ≥ 1 mm is close to certain almost everywhere, so it says little. Two more thresholds fill the gap:

    light       1–9.9 mm     = P(≥1)  − P(≥10)
    moderate   10–25 mm     = P(≥10) − P(≥25)
    heavy      25–50 mm     = P(≥25) − P(≥50)
    very heavy  ≥ 50 mm     = P(≥50)
    (dry: < 1 mm            = 1 − P(≥1))

Same data, features, date split and LightGBM settings as the ≥ 1 mm model (train.py), and the same hybrid
correction with the professional models (hybrid.py), fitted per threshold.

Rule, fixed before any result was seen: a threshold is shown on the site only if, on days the models never saw,
  1. the published (hybrid) forecast beats the calendar odds: Brier skill vs climatology with a 95% range above 0
     (whole days resampled, the forward split of the professional-forecast period), and
  2. it ranks days with ≥ T mm of NASA IMERG satellite rain better than chance (AUC 95% range above 0.5).
Otherwise that threshold is computed and reported, but not shown as a forecast.

Writes models/amount_<T>.txt, models/climatology_<T>.csv, models/hybrid_amounts.json and reports/amounts.json.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from . import hybrid, verify
from .config import MODELS, REPORTS, load_config
from .features import build, feature_columns
from .fetch import load_history
from .metrics import reliability, scores

log = logging.getLogger(__name__)
THRESHOLDS = (10, 25)
MIN_CLIM = 1e-3   # calendar odds of exactly 0 would make the skill score undefined


def _y(T: int) -> str:
    return f"y_{T}"


def _p(T: int) -> str:
    return f"p_{T}"


def _add_targets(df: pd.DataFrame) -> pd.DataFrame:
    for T in THRESHOLDS:
        df[_y(T)] = (df["y_amount"] >= T).astype(float).where(df["y_amount"].notna())
    return df


def monotone(p1, p10, p25, p50):
    """Chances of ≥ 1, 10, 25, 50 mm can't increase with the amount; separate models can disagree slightly."""
    a = np.asarray(p1, float)
    b = np.minimum(np.asarray(p10, float), a)
    c = np.minimum(np.asarray(p25, float), b)
    d = np.minimum(np.asarray(p50, float), c)
    return a, b, c, d


def categories(p1, p10, p25, p50) -> dict:
    a, b, c, d = monotone(p1, p10, p25, p50)
    return {"dry": 1 - a, "light": a - b, "moderate": b - c, "heavy": c - d, "very_heavy": d}


def run() -> dict:
    from .train import climatology_table, fit, refit, load_nwp   # same helpers as the main model
    cfg = load_config()
    hist = load_history()
    feat = build(hist)
    cols = feature_columns(feat)            # computed before the new targets exist, so they can't leak in
    lab = _add_targets(feat.dropna(subset=["y_rain"]).copy())
    t_end, v_end = pd.Timestamp(cfg["split"]["train_end"]), pd.Timestamp(cfg["split"]["valid_end"])
    train = lab[lab["target_date"] <= t_end]
    valid = lab[(lab["target_date"] > t_end) & (lab["target_date"] <= v_end)]
    test = lab[lab["target_date"] > v_end].copy()

    out = {"rule": __doc__.split("Rule, fixed before any result was seen:")[1].split("Writes ")[0].strip(),
           "thresholds": {}, "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
           "split": {"train_end": str(t_end.date()), "valid_end": str(v_end.date()),
                     "test": [str(test["target_date"].min().date()), str(test["target_date"].max().date())]}}
    models, prod_rounds = {}, {}
    for T in THRESHOLDS:
        m = fit(train, valid, cols, _y(T), cfg)
        models[T] = m
        test[_p(T)] = m.predict(test[cols], num_iteration=m.best_iteration)
        clim = climatology_table(train, _y(T))
        test["doy"] = test["target_date"].dt.day_of_year
        test = test.merge(clim.rename(columns={"p": f"p_clim_{T}"}), on=["town", "doy"], how="left").drop(columns=["doy"])
        test[f"p_clim_{T}"] = test[f"p_clim_{T}"].clip(lower=MIN_CLIM)
        log.info("≥%d mm: best iteration %d", T, m.best_iteration)

    nwp = load_nwp()
    if nwp is not None:
        test = test.merge(nwp, on=["town", "target_date"], how="left")
    try:
        from . import imerg
        im = imerg.truth()
    except Exception:
        im = None

    hybrid_specs = {}
    for T in THRESHOLDS:
        y, p, c = _y(T), _p(T), f"p_clim_{T}"
        r = {"label": f"≥ {T} mm", "base_rate_test": round(float(test[y].mean()), 4),
             "all_years": {"scores": {"model": scores(test[y], test[p], test[c]), "climatology": scores(test[y], test[c], test[c])},
                           "bootstrap": verify.bootstrap(test, y, c, {"model": p})}}
        # Forward split inside the professional-forecast period, exactly as hybrid.evaluate does for ≥ 1 mm.
        d = hybrid.nwp_era(test) if nwp is not None else pd.DataFrame()
        if len(d) >= 2000 and d["target_date"].nunique() >= 120:
            days = np.sort(d["target_date"].unique()); cut = days[len(days) // 2]
            first = d["target_date"] < cut
            hm = hybrid.fit(d[first], p, y)
            em = hybrid.fit(d[first], None, y)
            late = d[~first].copy()
            late["p_hybrid"] = hm.predict_proba(hybrid.design(late, p))[:, 1]
            late["p_ecmwf_cal"] = em.predict_proba(hybrid.design(late, None))[:, 1]
            fc = {"hybrid": "p_hybrid", "model": p, "ecmwf_cal": "p_ecmwf_cal"}
            r["fair"] = {"fit_period": [str(pd.Timestamp(days[0]).date()), str((pd.Timestamp(cut) - pd.Timedelta(days=1)).date())],
                         "test_period": [str(pd.Timestamp(cut).date()), str(pd.Timestamp(days[-1]).date())],
                         "scores": {n: scores(late[y], late[col], late[c]) for n, col in fc.items()},
                         "bootstrap": verify.bootstrap(late, y, c, fc, pairs=[("hybrid", "ecmwf_cal"), ("hybrid", "model")]),
                         "reliability": reliability(late[y].to_numpy(float), late["p_hybrid"].to_numpy(float), bins=10)}
            if im is not None:
                ind = verify.score_against(late, im, float(T), cfg["target"]["heavy_mm"], fc, climcol=c,
                                           pairs=[("hybrid", "ecmwf_cal"), ("hybrid", "model")], label=f"NASA IMERG ≥ {T} mm")
                r["fair"]["imerg"] = ind
            # Production hybrid for this threshold: fitted on the whole professional-forecast period.
            hybrid_specs[str(T)] = hybrid.to_dict(hybrid.fit(d, p, y), p)
        # The pre-registered decision.
        b = (r.get("fair") or {}).get("bootstrap", {}).get("skill", {}).get("hybrid")
        auc = ((r.get("fair") or {}).get("imerg") or {}).get("ranking", {}).get("auc", {}).get("hybrid") if r.get("fair") else None
        ok1 = bool(b and b["lo"] > 0)
        ok2 = bool(auc and auc.get("lo", 0) > 0.5)
        r["decision"] = {"skill_ok": ok1, "imerg_ok": ok2, "show": ok1 and ok2}
        out["thresholds"][str(T)] = r
        log.info("≥%d mm: decision %s", T, r["decision"])

    # Production models (all labelled data, rounds scaled as in train.py) and tables for the live forecast.
    MODELS.mkdir(exist_ok=True)
    for T in THRESHOLDS:
        m = models[T]
        rounds = max(50, int(m.best_iteration * len(lab) / len(train)))
        prod_rounds[str(T)] = rounds
        refit(lab, cols, _y(T), cfg, rounds).save_model(str(MODELS / f"amount_{T}.txt"))
        climatology_table(lab, _y(T)).to_csv(MODELS / f"climatology_{T}.csv", index=False)
    (MODELS / "hybrid_amounts.json").write_text(json.dumps({"specs": hybrid_specs, "features": cols,
        "show": {k: v["decision"]["show"] for k, v in out["thresholds"].items()}, "rounds": prod_rounds}, indent=1))
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / "amounts.json").write_text(json.dumps(out, indent=1, default=float))
    return out


# ----------------------------------------------------------------------------- live use

def load():
    """Production models + hybrid specs, or None before the first amounts training."""
    import lightgbm as lgb
    p = MODELS / "hybrid_amounts.json"
    if not p.exists() or not all((MODELS / f"amount_{T}.txt").exists() for T in THRESHOLDS):
        return None
    meta = json.loads(p.read_text())
    return {"meta": meta, "models": {T: lgb.Booster(model_file=str(MODELS / f"amount_{T}.txt")) for T in THRESHOLDS},
            "clim": {T: pd.read_csv(MODELS / f"climatology_{T}.csv") for T in THRESHOLDS}}


def add(today: pd.DataFrame, X: pd.DataFrame, A: dict | None) -> pd.DataFrame:
    """Adds p_10, p_25 (published: hybrid where its inputs exist) and p_base_10, p_base_25 to a forecast frame that
    already has p_rain, p_heavy and the nwp_* columns (merged by add_hybrid)."""
    today = today.copy()
    for T in THRESHOLDS:
        today[_p(T)] = np.nan
        today[f"p_base_{T}"] = np.nan
    if A is None:
        return today
    Xa = X.reindex(columns=A["meta"]["features"])
    for T in THRESHOLDS:
        base = A["models"][T].predict(Xa)
        today[f"p_base_{T}"] = base
        pub = base.copy()
        spec = A["meta"]["specs"].get(str(T))
        if spec is not None and "nwp_ecmwf_ifs025" in today:
            h = hybrid.apply(spec, base, *[today.get(c) for c in hybrid.NWP])
            pub = np.where(np.isnan(h), base, h)
        today[_p(T)] = pub
    # keep the four chances consistent: ≥1 ≥ ≥10 ≥ ≥25 ≥ ≥50
    a, b, c, d = monotone(today["p_rain"], today["p_10"], today["p_25"], today["p_heavy"])
    today["p_10"], today["p_25"] = b, c
    return today
