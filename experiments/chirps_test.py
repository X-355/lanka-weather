"""CHIRPS as a third independent referee. Rules (fixed first): experiments/chirps_RULES.md.

    python experiments/chirps_test.py fetch   # CHIRPS v2.0 daily at the 25 district points -> data/raw/chirps/daily.parquet
    python experiments/chirps_test.py test    # score -> reports/experiments/chirps.json

The test rebuilds the backtest exactly as training does (same split, the saved evaluation models trained on the
training years only, same baselines and professional forecasts) and runs the very same scoring code used for NASA
IMERG, with CHIRPS swapped in as the truth. IMERG is scored again alongside as a check that the rebuild matches the
published report.
"""
from __future__ import annotations

import io
import json
import logging
import sys
import time
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
import requests

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from lankaweather import imerg, train  # noqa: E402
from lankaweather.config import MODELS, load_config, towns  # noqa: E402
from lankaweather.features import build, feature_columns  # noqa: E402
from lankaweather.fetch import load_history  # noqa: E402

log = logging.getLogger("chirps")
DIR = ROOT / "data/raw/chirps"
OUT = ROOT / "reports/experiments/chirps.json"
ERDDAP = "https://coastwatch.pfeg.noaa.gov/erddap/griddap/chirps20GlobalDailyP05.csv"
START = "2022-01-01"
HALF = 0.125


def fetch() -> dict:
    DIR.mkdir(parents=True, exist_ok=True)
    s = requests.Session()
    s.headers["User-Agent"] = "lanka-weather/0.1 (+https://github.com/X-355/lanka-weather)"
    frames = []
    for t in towns():
        q = (f"precip[({START}T00:00:00Z):1:(last)]"
             f"[({t.lat - HALF:.3f}):1:({t.lat + HALF:.3f})][({t.lon - HALF:.3f}):1:({t.lon + HALF:.3f})]")
        for attempt in range(4):
            r = s.get(f"{ERDDAP}?{q}", timeout=600)
            if r.ok:
                break
            log.warning("%s: HTTP %s, retrying", t.key, r.status_code)
            time.sleep(20 * (attempt + 1))
        r.raise_for_status()
        d = pd.read_csv(io.StringIO(r.text), skiprows=[1])
        d["time"] = pd.to_datetime(d["time"]).dt.tz_localize(None).dt.normalize()
        day = d.groupby("time")["precip"].agg(["mean", "count"]).reset_index()
        day = day.rename(columns={"time": "date", "mean": "chirps_mm", "count": "cells"})
        day["town"] = t.key
        frames.append(day)
        log.info("%s: %d days, %d cells, to %s", t.key, len(day), int(day["cells"].median()), day["date"].max().date())
    out = pd.concat(frames, ignore_index=True)
    out.to_parquet(DIR / "daily.parquet", index=False)
    return {"rows": int(len(out)), "from": str(out["date"].min().date()), "to": str(out["date"].max().date())}


def truth() -> pd.DataFrame:
    d = pd.read_parquet(DIR / "daily.parquet").dropna(subset=["chirps_mm"])
    d = d.rename(columns={"date": "target_date", "chirps_mm": "obs_mm"})
    d["product"] = "chirps-v2-final"
    return d[["town", "target_date", "obs_mm", "product"]]


def rebuild_test(cfg: dict) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The backtest frame exactly as training builds it, predicted by the saved evaluation models."""
    rain_mm = cfg["target"]["rain_mm"]
    hist = load_history()
    feat = build(hist)
    cols = feature_columns(feat)
    lab = feat.dropna(subset=["y_rain"]).copy()
    t_end, v_end = pd.Timestamp(cfg["split"]["train_end"]), pd.Timestamp(cfg["split"]["valid_end"])
    tr = lab[lab["target_date"] <= t_end]
    test = lab[lab["target_date"] > v_end].copy()
    meta = json.loads((MODELS / "metadata.json").read_text())
    for target, fname in (("p_rain", "rain"), ("p_heavy", "heavy")):
        test[target] = lgb.Booster(model_file=str(MODELS / "eval" / f"{fname}.txt")).predict(test[meta.get("features", cols)])
    test = train.add_baselines(test, train.climatology_table(tr, "y_rain"), train.climatology_table(tr, "y_heavy"),
                               train.markov_table(tr, rain_mm), rain_mm)
    nwp = train.load_nwp()
    if nwp is not None:
        test = test.merge(nwp, on=["town", "target_date"], how="left")
    return test, hist


def verdict(rank: dict, a: str, b: str) -> str:
    """Rules: 95% interval of the AUC difference entirely above 0 / includes 0 / entirely below 0."""
    d = (rank or {}).get("diff", {}).get(f"{a} - {b}")
    if not d:
        return "not computed"
    return "confirms" if d["lo"] > 0 else "contradicts" if d["hi"] < 0 else "no clear difference"


def test() -> dict:
    cfg = load_config()
    test_df, hist = rebuild_test(cfg)
    real_imerg = imerg.truth
    check = train.evaluate_extended(test_df, hist, cfg).get("imerg")   # the published IMERG numbers, rebuilt
    imerg.truth = truth                                                 # same scoring code, CHIRPS as the truth
    try:
        res = train.evaluate_extended(test_df, hist, cfg).get("imerg")
    finally:
        imerg.truth = real_imerg
    out = {"rules": "experiments/chirps_RULES.md", "data": "CHIRPS v2.0 daily final, mean of cells within ±0.125° of each district point",
           "chirps": res, "imerg_rebuilt_check": {k: (v or {}).get("ranking") for k, v in (check or {}).items() if isinstance(v, dict)}}
    strict = (res or {}).get("strict")
    if not strict or strict.get("n", 0) < 400 or strict.get("n_days", 0) < 60:
        out["verdicts"] = "not enough data"
    else:
        out["verdicts"] = {f"{a} vs {b}": verdict(strict["ranking"], a, b)
                           for a, b in (("hybrid", "ecmwf_cal"), ("hybrid", "model"), ("model", "ecmwf_cal"))}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1, default=float))
    return out


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "fetch":
        print(json.dumps(fetch(), indent=1))
    elif cmd == "test":
        r = test()
        print(json.dumps({k: r[k] for k in ("verdicts",)}, indent=1))
    else:
        sys.exit(__doc__)
