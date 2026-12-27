"""Rain model v2 (experiments/rain_v2/RULES.md): fit, "already seen" backtest, production refit and freeze.

The current model's code and settings, with four IMERG Early inputs added. ERA5 >= 1 mm stays the target.

    python experiments/rain_v2/fit.py            # needs data/raw/rain_v2_imerg/early_daily.parquet complete

The model was frozen on 23 Dec 2026, before its first evening save, and must not change during the live record, so this
stops if the frozen files exist. To check that it can be reproduced, work in a copy of the repo with models/rain_v2 removed.
"""
from __future__ import annotations

import json
import logging
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from lankaweather import hybrid, rain_v2_imerg, train  # noqa: E402
from lankaweather.config import load_config  # noqa: E402
from lankaweather.features import build, feature_columns  # noqa: E402

log = logging.getLogger("rain_v2")
OUT = ROOT / "models" / "rain_v2"
REP = ROOT / "experiments" / "rain_v2"
IMERG = ROOT / "data" / "raw" / "rain_v2_imerg" / "early_daily.parquet"
DATA_END = pd.Timestamp("2026-11-27")          # the current model's last target day (models/metadata.json)
IMERG_COLS = rain_v2_imerg.IMERG_COLS


def imerg_inputs() -> pd.DataFrame:
    return rain_v2_imerg.inputs()


def features():
    hist = train.load_history()
    feat = build(hist)
    base_cols = feature_columns(feat)
    feat = feat.merge(imerg_inputs(), on=["town", "date"], how="left")
    return feat, base_cols + IMERG_COLS, hist


def _bss(p, y, ref):
    b = np.mean((p - y) ** 2)
    r = np.mean((ref - y) ** 2)
    return 1 - b / r


def already_seen(test: pd.DataFrame, hist: pd.DataFrame) -> dict:
    """v2 (eval model) vs the current eval model on the current test period, against CHIRPS, gauges, IMERG, ERA5.
    Decides nothing (RULES.md: these days have been looked at before)."""
    cur = pd.read_parquet(ROOT / "reports" / "test_predictions.parquet")[["town", "target_date", "p_rain"]]
    cur = cur.rename(columns={"p_rain": "p_current"})
    t = test[["town", "target_date", "p_rain", "y_rain"]].rename(columns={"p_rain": "p_v2"}).merge(
        cur, on=["town", "target_date"], how="inner")
    out = {"n_town_days": int(len(t)), "period": [str(t.target_date.min().date()), str(t.target_date.max().date())]}
    rng = np.random.default_rng(20261223)

    def score(df, ycol, label):
        df = df.dropna(subset=[ycol, "p_v2", "p_current"])
        y = df[ycol].astype(float).to_numpy()
        days = df["target_date"].to_numpy()
        est = _bss(df.p_v2.to_numpy(), y, df.p_current.to_numpy())
        ud = np.unique(days)
        idx = {d: np.flatnonzero(days == d) for d in ud}
        bs = []
        for _ in range(2000):
            pick = np.concatenate([idx[d] for d in rng.choice(ud, len(ud))])
            bs.append(_bss(df.p_v2.to_numpy()[pick], y[pick], df.p_current.to_numpy()[pick]))
        out[label] = {"n": int(len(df)), "days": int(len(ud)), "bss_v2_over_current": round(float(est), 4),
                      "lo": round(float(np.percentile(bs, 2.5)), 4), "hi": round(float(np.percentile(bs, 97.5)), 4),
                      "brier_v2": round(float(np.mean((df.p_v2 - y) ** 2)), 4),
                      "brier_current": round(float(np.mean((df.p_current - y) ** 2)), 4)}

    score(t, "y_rain", "era5")
    ch = pd.read_parquet(ROOT / "data" / "raw" / "chirps" / "daily.parquet")
    ch["target_date"] = pd.to_datetime(ch["date"])
    ch["y_chirps"] = (ch["chirps_mm"] >= 1.0).astype(float)
    score(t.merge(ch[["town", "target_date", "y_chirps"]], on=["town", "target_date"]), "y_chirps", "chirps")
    im = pd.read_parquet(ROOT / "data" / "raw" / "imerg" / "daily.parquet")
    im["target_date"] = pd.to_datetime(im["date"])
    im["y_imerg"] = (im["imerg_mm"] >= 1.0).astype(float)
    score(t.merge(im[["town", "target_date", "y_imerg"]], on=["town", "target_date"]), "y_imerg", "imerg")
    try:
        from lankaweather import gauges
        g, ginfo = gauges.truth(era5=hist)
        if g is not None and len(g):
            g["y_gauge"] = (g["obs_mm"] >= 1.0).astype(float)
            # one gauge-day per row: several stations near a town each count, as in the main report
            score(t.merge(g[["town", "target_date", "y_gauge"]], on=["town", "target_date"]), "y_gauge", "gauges")
            out["gauges_info"] = ginfo
    except Exception as e:  # reported, not hidden
        out["gauges_error"] = repr(e)
    return out


def run() -> dict:
    cfg = load_config()
    feat, cols, hist = features()
    lab = feat.dropna(subset=["y_rain"])
    lab = lab[lab["target_date"] <= DATA_END].copy()
    t_end, v_end = pd.Timestamp(cfg["split"]["train_end"]), pd.Timestamp(cfg["split"]["valid_end"])
    tr = lab[lab.target_date <= t_end]
    va = lab[(lab.target_date > t_end) & (lab.target_date <= v_end)]
    te = lab[lab.target_date > v_end].copy()
    log.info("rows train %d valid %d test %d, %d inputs; IMERG present in %.1f%% of rows",
             len(tr), len(va), len(te), len(cols), 100 * lab["imerg_1d"].notna().mean())
    m = train.fit(tr, va, cols, "y_rain", cfg)
    te["p_rain"] = m.predict(te[cols], num_iteration=m.best_iteration)
    seen = already_seen(te, hist)

    # production refit, exactly as train.run(): rounds scaled with the extra data
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "eval").mkdir(exist_ok=True)
    m.save_model(str(OUT / "eval" / "rain.txt"), num_iteration=m.best_iteration)
    rounds = max(50, int(m.best_iteration * len(lab) / len(tr)))
    train.refit(lab, cols, "y_rain", cfg, rounds).save_model(str(OUT / "rain.txt"))

    # hybrid v2: the current hybrid's rain form, refitted on v2's eval chances over the same NWP era
    nwp = train.load_nwp()
    hyb = None
    if nwp is not None:
        h = te.merge(nwp, on=["town", "target_date"], how="left")
        d = hybrid.nwp_era(h)
        if len(d) >= 2000:
            hyb = {"rain": hybrid.to_dict(hybrid.fit(d, "p_rain", "y_rain"), "p_rain"),
                   "fit_period": [str(d.target_date.min().date()), str(d.target_date.max().date())], "n": int(len(d))}
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta = {"model": "rain_v2", "rules": "experiments/rain_v2/RULES.md", "frozen_at": now, "features": cols,
            "categorical": train.CATEGORICAL, "target": "ERA5 >= 1.0 mm (y_rain)",
            "data_range": [str(lab.date.min().date()), str(lab.target_date.max().date())],
            "best_iteration": int(m.best_iteration), "production_rounds": rounds,
            "rows": {"train": len(tr), "valid": len(va), "test": len(te), "all": len(lab)},
            "imerg_share_of_rows": round(float(lab["imerg_1d"].notna().mean()), 4), "hybrid": hyb}
    (OUT / "metadata.json").write_text(json.dumps(meta, indent=2))
    imp = m.feature_importance("gain")
    imp = dict(sorted(zip(cols, (imp / imp.sum()).round(4).tolist()), key=lambda x: -x[1])[:20])
    (REP / "already_seen.json").write_text(json.dumps({"label": "ALREADY SEEN: decides nothing", **seen,
                                                       "top_inputs": imp}, indent=2))
    return {"meta": meta, "already_seen": seen}


if __name__ == "__main__":
    if (OUT / "rain.txt").exists():
        sys.exit("models/rain_v2 is frozen (rules: experiments/rain_v2/RULES.md). Nothing was run or changed.")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    print(json.dumps(run(), indent=1)[:4000])
