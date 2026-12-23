"""Rain model v2 (experiments/rain_v2/RULES.md): NASA IMERG V07 *Early* daily rain at the 25 district points,
June 2000 onward, for the four satellite inputs.

Same box, cells and 3×3 mean as lankaweather/imerg.py, but Early run only (the only run available by the evening
save; training must use the same run). Data only: nothing on the site uses it.

    python -m lankaweather.rain_v2_imerg --hours 4
"""
from __future__ import annotations

import argparse
import logging
import time
from datetime import date, timedelta

import numpy as np
import pandas as pd
import requests

from . import imerg
from .config import ROOT

log = logging.getLogger(__name__)
PATH = ROOT / "data" / "raw" / "rain_v2_imerg" / "early_daily.parquet"
START = date(2000, 6, 1)


IMERG_COLS = ["imerg_1d", "imerg_3d", "imerg_7d", "imerg_30d"]


def inputs(d: pd.DataFrame | None = None) -> pd.DataFrame:
    """The four v2 inputs per town and feature-row date t (the evening of the save; target t+1). The latest complete
    IMERG day is t-1 (the UTC day ending 05:30 Sri Lanka time on day t). Totals over 1, 3, 7 and 30 IMERG days ending
    t-1, as log(1+mm); missing if any day in the window is missing (RULES.md)."""
    d = load() if d is None else d
    d = d.copy()
    d["date"] = pd.to_datetime(d["date"])
    out = []
    for town, g in d.groupby("town"):
        s = g.set_index("date")["mm"].sort_index()
        s = s.reindex(pd.date_range(s.index.min(), s.index.max(), freq="D"))
        f = pd.DataFrame(index=s.index)
        for n, c in zip((1, 3, 7, 30), IMERG_COLS):
            f[c] = np.log1p(s.rolling(n, min_periods=n).sum())
        f.index = f.index + pd.Timedelta(days=1)
        f["town"] = town
        out.append(f.rename_axis("date").reset_index())
    return pd.concat(out, ignore_index=True)


def load() -> pd.DataFrame:
    if PATH.exists():
        return pd.read_parquet(PATH)
    return pd.DataFrame(columns=["date", "town", "mm"])


def fetch(hours: float = 4.0, max_failures: int = 20, flush_every: int = 300) -> dict:
    s = imerg._session()
    if s is None:
        log.info("no EARTHDATA_TOKEN; skipping")
        return {"skipped": "no token"}
    PATH.parent.mkdir(parents=True, exist_ok=True)
    old = load()
    have = set(pd.to_datetime(old["date"]).dt.date) if len(old) else set()
    end = date.today() - timedelta(days=1)
    todo = [START + timedelta(days=k) for k in range((end - START).days + 1)]
    todo = [d for d in todo if d not in have]
    t0, fails, rows, done, missing = time.monotonic(), 0, [], 0, []

    def flush():
        nonlocal old, rows
        if not rows:
            return
        nf = pd.DataFrame(rows)
        old = pd.concat([old, nf], ignore_index=True).drop_duplicates(["date", "town"], keep="last")
        old = old.sort_values(["date", "town"]).reset_index(drop=True)
        old.to_parquet(PATH, index=False)
        rows = []

    for d in todo:
        if time.monotonic() - t0 > hours * 3600:
            log.info("time limit reached")
            break
        if fails >= max_failures:
            log.warning("%d network errors in a row; stopping", fails)
            break
        try:
            a = None
            for wait in (20, 60, None):   # Earthdata sometimes answers 401 for a moment during long runs
                try:
                    a = imerg._fetch_day(s, "early", d)
                    break
                except PermissionError:
                    if wait is None:
                        raise
                    log.warning("Earthdata refused for a moment; retrying in %d s", wait)
                    time.sleep(wait)
            fails = 0
        except PermissionError:
            flush()                       # keep what this run already fetched
            raise
        except requests.RequestException as e:
            log.warning("%s: %s", d, e)
            fails += 1
            continue
        if a is None:
            missing.append(d.isoformat())
            continue
        for town, v in imerg._district_values(a).items():
            rows.append({"date": pd.Timestamp(d), "town": town, "mm": round(v, 2)})
        done += 1
        if done % flush_every == 0:
            flush()
            log.info("%d days so far (latest %s)", done, d)
    flush()
    left = len(todo) - done - len(missing)
    stats = {"days_added": done, "no_file": len(missing), "no_file_sample": missing[:10], "remaining": left,
             "total_days": int(old["date"].nunique()) if len(old) else 0}
    log.info("rain v2 IMERG Early: %s", stats)
    print(stats)
    return stats


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("--hours", type=float, default=4.0)
    fetch(hours=ap.parse_args().hours)
