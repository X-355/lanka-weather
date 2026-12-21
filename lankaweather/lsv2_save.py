"""Landslide test v2: the evening save (RULES.md, "The live record").

Every evening between 18:00 and 22:00 Sri Lanka time, one line per target day D (tomorrow) is appended to
data/landslide_v2_record/chances.jsonl: the save time, D, the IMERG files and forecast run used, each district's chance
from model 1 and model 2, and NBRI's levels as published by 16:00 (a check of the later reconstruction).

Isolation: this runs in its own workflow (.github/workflows/landslide_v2_save.yml), never inside the nightly run. It
writes only data/landslide_v2_record/. Whatever goes wrong here, the nightly forecast, sea record and time-of-day /
cricket record are untouched; a failed evening is logged in save_log.jsonl and counts as "missing", never as a miss.

  python -m lankaweather.lsv2_save            # the real save (refuses outside 18:00–22:00, or if D is already saved)
  python -m lankaweather.lsv2_save --dry-run  # computes everything, prints the line, writes nothing
  python -m lankaweather.lsv2_save --probe    # before freezing: checks IMERG, forecast and NBRI sources, writes nothing
"""
from __future__ import annotations

import argparse
import json
import os
import logging
import re
import subprocess
import tempfile
from datetime import date, datetime, timedelta, timezone

import numpy as np
import pandas as pd
import requests

from .config import ROOT
from .http import Client
from . import imerg_grid, lsv2_cells, lsv2_features as F, lsv2_forecast

log = logging.getLogger(__name__)
REC = ROOT / "data" / "landslide_v2_record"
CHANCES, SAVELOG, MODEL = REC / "chances.jsonl", REC / "save_log.jsonl", REC / "model.json"
SLT = timezone(timedelta(hours=5, minutes=30))
DMC_LIST = "https://www.dmc.gov.lk/index.php?option=com_dmcreports&view=reports&Itemid=276&report_type_id=5&lang=en"
DMC_BASE = "https://www.dmc.gov.lk"
ROW = re.compile(r"<tr[^>]*>\s*<td>\s*([^<]*?)\s*</td>\s*<td>\s*(\d{4}-\d{2}-\d{2})\s*</td>\s*<td>\s*(\d{1,2}:\d{2})\s*</td>"
                 r".*?href=\"(/images/dmcreports/[^\"]+\.pdf)\"", re.S | re.I)
MID = re.compile(r"LEWM-(\d{2})-(\d{2})-(\d{4})-(\d{2}):?(\d{2})-(\d+)")


def now_slt() -> datetime:
    return datetime.now(SLT)


def saved_days() -> set:
    if not CHANCES.exists():
        return set()
    return {json.loads(l)["target_day"] for l in CHANCES.read_text().splitlines() if l.strip()}


def log_event(rec: dict) -> None:
    REC.mkdir(parents=True, exist_ok=True)
    with open(SAVELOG, "a") as f:
        f.write(json.dumps(rec) + "\n")


# ---------------------------------------------------------------- rain (IMERG Early)
def district_means(a: np.ndarray) -> dict:
    W = F._weights()
    out = {}
    for k, dist in enumerate(F.DISTRICTS):
        w = W[k]
        ok = np.isfinite(a) & (w > 0)
        out[dist] = float((a[ok] * w[ok]).sum() / w[ok].sum()) if ok.any() else np.nan
    return out


def rain_days(D: date, fetcher) -> pd.DataFrame:
    """District day/morning table for D−36 … D−1: stored days from the backfill, plus D−2 if not stored yet
    (its daily file, else the sum of its 48 half-hours) and D−1's morning (05:30–16:00 Sri Lanka time), fetched now."""
    days = F.imerg_district_days(D - timedelta(days=37), D - timedelta(days=2))
    t2, t1 = D - timedelta(days=2), D - timedelta(days=1)
    if t2 not in days.index:
        dl = fetcher.daily(t2)
        if dl is None:
            tot, n = fetcher.halfhours(t2, range(48))
            dl = tot if n == 48 else None
        mo, n = fetcher.morning(t2)
        if dl is not None:
            rec = {"n_hh": n}
            dm, mm = district_means(dl), district_means(mo) if mo is not None else {}
            for dist in F.DISTRICTS:
                rec[f"day_{dist}"] = dm[dist]
                rec[f"morn_{dist}"] = mm.get(dist, np.nan)
            days.loc[t2] = pd.Series(rec)
    mo, n = fetcher.morning(t1)
    rec = {"n_hh": n}
    mm = district_means(mo) if mo is not None else {}
    for dist in F.DISTRICTS:
        rec[f"day_{dist}"] = np.nan                       # D−1 is not over yet: only its morning is used
        rec[f"morn_{dist}"] = mm.get(dist, np.nan)
    days.loc[t1] = pd.Series(rec)
    return days.sort_index()


# ---------------------------------------------------------------- NBRI as published by 16:00 (a check only)
def nbri_at_16(D: date) -> tuple[dict | None, str]:
    """NBRI's district level and share for D from the warning reports DMC lists, issued by 16:00 on D−1."""
    import sys
    sys.path.insert(0, str(ROOT / "experiments" / "landslide_area"))
    try:
        import parse_warnings
        cut = datetime(D.year, D.month, D.day) - timedelta(hours=8)          # 16:00 on D−1
        html = requests.get(DMC_LIST, timeout=60).text
        rows = [(t, d, h, u) for t, d, h, u in ROW.findall(html)
                if cut - timedelta(days=3) <= datetime.fromisoformat(f"{d} {int(h.split(':')[0]):02d}:{h.split(':')[1]}") <= cut]
        levels: dict = {}
        read = 0
        with tempfile.TemporaryDirectory() as tmp:
            for _t, _d, _h, u in rows:
                pdf = f"{tmp}/r.pdf"
                open(pdf, "wb").write(requests.get(DMC_BASE + u, timeout=60).content)
                txt = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, timeout=60).stdout
                out: list = []
                if not parse_warnings.parse(u.rsplit("/", 1)[1][:-4], txt, out) or not out:
                    continue
                read += 1
                m = MID.search(out[0]["message_id"] or "")
                t = (datetime(int(m.group(3)), int(m.group(2)), int(m.group(1)), int(m.group(4)), int(m.group(5)))
                     if m else datetime.fromisoformat(out[0]["valid_from"]))
                vt = datetime.fromisoformat(out[0]["valid_to"]) if out[0]["valid_to"] else t + timedelta(hours=24)
                if t > cut or vt <= datetime(D.year, D.month, D.day) or t >= datetime(D.year, D.month, D.day) + timedelta(days=1):
                    continue
                for w in out:
                    levels[w["ds_pcode"]] = max(levels.get(w["ds_pcode"], 0), int(w["level"]))
        ds = pd.read_csv(ROOT / "config" / "ds_divisions.csv")
        res = {}
        for dist in F.DISTRICTS:
            pcs = [r.adm3_pcode for r in ds.itertuples() if r.adm2_name.lower().replace(" ", "_") == dist]
            lv = [levels.get(p, 0) for p in pcs]
            top = max(lv)
            res[dist] = {"level": top, "share": round(sum(1 for x in lv if x == top) / len(lv), 4)}
        return res, f"ok: {len(rows)} reports listed in the 3 days to 16:00, {read} read"
    except Exception as e:                                   # a check only: never stops the save
        return None, f"unavailable: {type(e).__name__}: {e}"[:300]


# ---------------------------------------------------------------- the save
def chances(model: dict, feats: pd.DataFrame) -> dict:
    cols = model["features"]
    X = feats[cols].values
    z = (X - np.array(model["scaler_mean"])) / np.array(model["scaler_scale"])
    p = 1 / (1 + np.exp(-(z @ np.array(model["coef"]) + model["intercept"])))
    return {d: round(float(v), 6) for d, v in zip(feats.district, p)}


PROBE_MODEL = {"features": [], "scaler_mean": [], "scaler_scale": [], "coef": [], "intercept": 0.0}


def build_line(D: date, probe: bool = False) -> dict:
    """probe: before the models are frozen, check every data source with an empty model (chances are meaningless)."""
    frozen = ({"models": {"model_1": PROBE_MODEL, "model_2": PROBE_MODEL}} if probe else json.loads(MODEL.read_text()))
    s = imerg_grid._session()
    if s is None:
        raise RuntimeError("no EARTHDATA_TOKEN")
    fetcher = imerg_grid.Fetcher(s)
    days = rain_days(D, fetcher)
    rw = F.rain_windows(days, D)
    if rw is None:
        if not probe:
            raise RuntimeError("IMERG data missing beyond the rules' limits (no save tonight)")
        stored = sorted(d for d in days.index if not pd.isna(days.loc[d, f"day_{F.DISTRICTS[0]}"]))
        line = {"probe": True, "target_day": D.isoformat(),
                "imerg": {"morning_files_found_today": int(days.loc[D - timedelta(days=1), "n_hh"]),
                          "stored_days_in_window": len(stored),
                          "note": "rain windows impossible yet: the backfill has not reached these days"}}
        return _probe_rest(line, D)
    sn, cs = F.season(D)
    feats = pd.DataFrame([{"district": d, "sin": sn, "cos": cs,
                           **{"l_" + k: float(np.log1p(max(0.0, rw[d][k]))) for k in ("r24", "r72", "r7", "r28")}}
                          for d in F.DISTRICTS])
    for d in F.DISTRICTS[1:]:
        feats[f"dist_{d}"] = (feats.district == d).astype(float)
    line = {"saved_at_slt": now_slt().isoformat(timespec="seconds"), "target_day": D.isoformat(),
            "imerg": {"morning_files_found": int(days.loc[D - timedelta(days=1), "n_hh"]),
                      "missing_halfhours_by_district": {d: rw[d]["missing_halfhours"] for d in F.DISTRICTS}},
            "model_1": chances(frozen["models"]["model_1"], feats)}
    run_day = D - timedelta(days=1)
    line["forecast_run"] = f"{run_day.isoformat()}T00:00Z ECMWF IFS HRES (Open-Meteo Single Runs API)"
    try:
        tot = lsv2_forecast.request(Client(budget=400, min_interval=1), run_day, lsv2_cells.points())
        if not lsv2_forecast.usable(tot):
            raise RuntimeError(f"{np.isnan(tot).mean():.0%} of points missing")
        fc = F.forecast_from_totals(tot)
        feats["l_fc"] = [float(np.log1p(max(0.0, fc[d]))) for d in feats.district]
        line["model_2"] = chances(frozen["models"]["model_2"], feats)
        line["forecast_status"] = "ok"
    except Exception as e:
        line["model_2"] = None                               # model 2 missing tonight; model 1 is still saved
        line["forecast_status"] = f"missing: {type(e).__name__}: {e}"[:300]
    nb, status = nbri_at_16(D)
    line["nbri_at_1600"] = nb
    line["nbri_status"] = status
    try:
        line["code_commit"] = subprocess.check_output(["git", "-C", str(ROOT), "rev-parse", "HEAD"], text=True).strip()
    except Exception:
        line["code_commit"] = "unknown"
    return line


def _probe_rest(line: dict, D: date) -> dict:
    run_day = D - timedelta(days=1)
    try:
        tot = lsv2_forecast.request(Client(budget=400, min_interval=1), run_day, lsv2_cells.points())
        fc = F.forecast_from_totals(tot)
        line["forecast"] = {"run": f"{run_day.isoformat()}T00:00Z", "points": len(tot),
                            "missing_share": round(float(np.isnan(tot).mean()), 3),
                            "district_mm": {d: round(float(v), 1) for d, v in fc.items()}}
    except Exception as e:
        line["forecast"] = f"failed: {type(e).__name__}: {e}"[:300]
    line["nbri_at_1600"], line["nbri_status"] = nbri_at_16(D)
    test_day = os.environ.get("LSV2_PROBE_NBRI_DAY")             # probe only: read a past day's NBRI reports too
    if test_day:
        line["nbri_test_day"] = test_day
        line["nbri_test"], line["nbri_test_status"] = nbri_at_16(date.fromisoformat(test_day))
    return line


def main(dry_run: bool = False, probe: bool = False) -> int:
    now = now_slt()
    D = now.date() + timedelta(days=1)
    base = {"at_slt": now.isoformat(timespec="seconds"), "target_day": D.isoformat(), "dry_run": dry_run}
    if not dry_run and not (18 <= now.hour < 22):
        log.info("outside 18:00–22:00 Sri Lanka time: nothing saved")
        return 0
    if not dry_run and D.isoformat() in saved_days():
        log.info("%s already saved", D)
        return 0
    if probe:
        print(json.dumps(build_line(D, probe=True), indent=1, default=float))
        return 0
    if not MODEL.exists():
        log.warning("models not frozen yet: nothing saved")
        return 0
    try:
        line = build_line(D)
    except Exception as e:
        log.warning("no save for %s: %s", D, e)
        if not dry_run:
            log_event({**base, "result": "missing", "reason": f"{type(e).__name__}: {e}"[:500]})
        return 0
    if dry_run:
        print(json.dumps(line, indent=1, default=float))
        return 0
    if not (18 <= now_slt().hour < 22):                     # the work ran past 22:00: too late, not saved
        log_event({**base, "result": "missing", "reason": "finished after 22:00"})
        return 0
    REC.mkdir(parents=True, exist_ok=True)
    with open(CHANCES, "a") as f:
        f.write(json.dumps(line, separators=(",", ":"), default=float) + "\n")
    log_event({**base, "result": "saved", "forecast": line["forecast_status"], "nbri": line["nbri_status"]})
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--probe", action="store_true", help="check the data sources before the models are frozen")
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    raise SystemExit(main(a.dry_run or a.probe, a.probe))
