"""Rain model v2 live record (experiments/rain_v2/RULES.md): one line per evening, 18:00-22:00 Sri Lanka time.

For tomorrow's target day it saves, per district capital, the chances from v2, hybrid v2, the current model and the
current hybrid. v2 uses the exact inputs of tonight's saved forecast (data/live_features/, written by the nightly run)
plus the four IMERG Early inputs. The current model's chances are copied from tonight's evening row in the ledger.

Separate from the nightly run: if it fails, nothing else is affected and the evening is missing, not a miss.

    python -m lankaweather.rain_v2_save [--dry-run]
"""
from __future__ import annotations

import argparse
import json
import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import lightgbm as lgb
import numpy as np
import pandas as pd

from . import hybrid, rain_v2_imerg
from .config import LEDGER, MODELS, ROOT

log = logging.getLogger(__name__)
TZ = ZoneInfo("Asia/Colombo")
MODEL_DIR = MODELS / "rain_v2"
REC = ROOT / "data" / "rain_v2_record" / "chances.jsonl"
LOG = ROOT / "data" / "rain_v2_record" / "save_log.jsonl"


def _saved_targets() -> set[str]:
    if not REC.exists():
        return set()
    return {json.loads(l)["target_date"] for l in REC.read_text().splitlines() if l.strip()}


def _log(entry: dict, dry: bool) -> None:
    print(json.dumps(entry))
    if not dry:
        LOG.parent.mkdir(parents=True, exist_ok=True)
        with LOG.open("a") as f:
            f.write(json.dumps(entry) + "\n")


def run(dry: bool = False) -> dict:
    now = datetime.now(TZ)
    target = (now + timedelta(days=1)).date().isoformat()
    base = {"at": now.isoformat(timespec="seconds"), "target_date": target, "dry_run": dry}
    if not (18 <= now.hour < 22):
        e = {**base, "result": "outside 18:00-22:00, nothing saved"}
        _log(e, True)
        return e
    if target in _saved_targets():
        e = {**base, "result": "already saved"}
        _log(e, True)
        return e
    if not (MODEL_DIR / "rain.txt").exists():
        e = {**base, "result": "model not frozen yet"}
        _log(e, dry)
        return e
    feat_path = ROOT / "data" / "live_features" / f"{target}.parquet"
    if not feat_path.exists():
        e = {**base, "result": "missing: tonight's forecast inputs not found (nightly run not done or failed)"}
        _log(e, dry)
        return e
    meta = json.loads((MODEL_DIR / "metadata.json").read_text())
    today = pd.read_parquet(feat_path)
    issue = pd.Timestamp(today["date"].iloc[0])
    try:
        rain_v2_imerg.fetch(hours=0.15)              # the last few IMERG Early days, if the noon run missed them
    except Exception as ex:  # noqa: BLE001
        log.warning("IMERG top-up failed: %r", ex)
    im = rain_v2_imerg.inputs()
    today = today.merge(im[im["date"] == issue], on=["town", "date"], how="left")
    X = today.reindex(columns=meta["features"])
    today["p_v2"] = lgb.Booster(model_file=str(MODEL_DIR / "rain.txt")).predict(X)

    led = pd.read_csv(LEDGER, dtype={"target_date": str})
    led = led[(led["target_date"] == target) & (led["issue_slot"].fillna("evening") == "evening")]
    led = led.drop_duplicates("town").set_index("town")
    today = today[today["town"].isin(led.index)].copy()
    nwp = [led.reindex(today["town"])[c].to_numpy(dtype=float) if c in led else None for c in hybrid.NWP]
    spec = (meta.get("hybrid") or {}).get("rain")
    today["p_v2_hybrid"] = hybrid.apply(spec, today["p_v2"].to_numpy(), *nwp) if spec else np.nan
    L = led.reindex(today["town"])
    towns = {}
    for i, t in enumerate(today["town"]):
        r = L.iloc[i]
        towns[t] = {"v2": round(float(today["p_v2"].iloc[i]), 4),
                    "v2_hybrid": None if np.isnan(today["p_v2_hybrid"].iloc[i]) else round(float(today["p_v2_hybrid"].iloc[i]), 4),
                    "current": None if pd.isna(r["p_base"]) else round(float(r["p_base"]), 4),
                    "current_hybrid": None if pd.isna(r["p_rain"]) else round(float(r["p_rain"]), 4),
                    "current_method": r["method"],
                    "imerg_missing": bool(today[rain_v2_imerg.IMERG_COLS].iloc[i].isna().any())}
    line = {"saved_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "target_date": target,
            "issue_date": str(issue.date()), "forecast_issued_at": str(today["issued_at"].iloc[0]),
            "latest_imerg_day": str((issue - pd.Timedelta(days=1)).date()), "model": meta.get("frozen_at"),
            "towns": towns}
    if not dry:
        REC.parent.mkdir(parents=True, exist_ok=True)
        with REC.open("a") as f:
            f.write(json.dumps(line) + "\n")
    _log({**base, "result": "saved" if not dry else "dry run", "towns": len(towns)}, dry)
    return line


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    print(json.dumps(run(dry=a.dry_run))[:3000])
