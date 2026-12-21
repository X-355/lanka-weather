"""Landslide test v2, model 2 input: ECMWF IFS HRES forecast rain from the 00 UTC run of day D−1.

RULES.md (experiments/landslide_v2): rain from 16:00 Sri Lanka time on D−1 (10:30 UTC) to the end of D (18:30 UTC),
from the 00 UTC run of D−1 (ready around midday Sri Lanka time), via Open-Meteo's Single Runs API, averaged over the
district. The training archive and the live record use the same request.

Sample points: the 0.1° cell centres of lsv2_cells (Open-Meteo returns the nearest model grid point for each), so the
forecast is averaged over each district with the same weights as IMERG.

Hourly precipitation at time t is the total over (t−1 h, t]. The window 10:30 UTC D−1 → 18:30 UTC D therefore takes
half of the hour ending 11:00 UTC on D−1, every hour ending 12:00 UTC D−1 … 18:00 UTC D, and half of the hour ending
19:00 UTC D (32 hours in all).

Files: data/raw/ecmwf_runs/YYYY-MM.npz, one row per run date (= D−1): window total (mm) at each point, float32, NaN
where the point had a missing hour. A run counts as missing for the model if more than 5% of points are NaN.

Open-Meteo counts each location as one call (303 per run). The backfill keeps well under the free limits (600/min,
5,000/h, 10,000/day): one run every 4 minutes, 9,000 a day at most, in its own workflow away from the nightly run.
"""
from __future__ import annotations

import argparse
import logging
import time
from datetime import date, datetime, timedelta

import numpy as np

from .config import ROOT
from .http import BudgetExhausted, Client, RateLimited
from . import lsv2_cells

log = logging.getLogger(__name__)
URL = "https://single-runs-api.open-meteo.com/v1/forecast"
DIR = ROOT / "data" / "raw" / "ecmwf_runs"
START = date(2024, 3, 2)          # first run date we use (D−1); training starts with D = 1 Apr 2024
MAX_NAN_SHARE = 0.05


def window_weights(run_day: date, times: list[str]) -> np.ndarray:
    """Weight of each hourly value (UTC, accumulation over the hour ending at that time) in the window."""
    t0 = datetime(run_day.year, run_day.month, run_day.day, 10, 30)
    t1 = t0 + timedelta(hours=32)
    w = np.zeros(len(times))
    for k, s in enumerate(times):
        end = datetime.fromisoformat(s)
        start = end - timedelta(hours=1)
        ov = (min(end, t1) - max(start, t0)).total_seconds() / 3600
        w[k] = max(0.0, ov)
    return w


def window_totals(run_day: date, payload) -> np.ndarray:
    """Window total per point from an Open-Meteo response (a list for several locations)."""
    items = payload if isinstance(payload, list) else [payload]
    out = np.full(len(items), np.nan, dtype=np.float32)
    for n, it in enumerate(items):
        h = it.get("hourly", {})
        key = "precipitation" if "precipitation" in h else next((k for k in h if k.startswith("precipitation")), None)
        if key is None:
            continue
        w = window_weights(run_day, h["time"])
        v = np.array([np.nan if x is None else float(x) for x in h[key]])
        used = w > 0
        if used.sum() < 33 or np.isnan(v[used]).any():
            continue                   # a missing hour inside the window: this point is missing
        out[n] = float((v[used] * w[used]).sum())
    return out


def request(client: Client, run_day: date, pts) -> np.ndarray:
    params = {
        "latitude": ",".join(f"{p[1]:.2f}" for p in pts),
        "longitude": ",".join(f"{p[0]:.2f}" for p in pts),
        "hourly": "precipitation",
        "models": "ecmwf_ifs",
        "run": f"{run_day.isoformat()}T00:00",
        "timezone": "GMT",
        "timeformat": "iso8601",
    }
    payload = client.get_json(URL, params, weight=float(len(pts)))
    tot = window_totals(run_day, payload)
    if len(tot) != len(pts):
        raise RuntimeError(f"expected {len(pts)} locations, got {len(tot)}")
    return tot


def _path(y, m):
    return DIR / f"{y:04d}-{m:02d}.npz"


def load_month(y: int, m: int) -> dict:
    p = _path(y, m)
    if not p.exists():
        return {}
    z = np.load(p)
    return {date.fromisoformat(str(d)): z["totals"][i] for i, d in enumerate(z["run_dates"])}


def save_month(y: int, m: int, rows: dict, pts) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    ds = sorted(rows)
    np.savez_compressed(_path(y, m), run_dates=np.array([d.isoformat() for d in ds]),
                        totals=np.stack([rows[d] for d in ds]).astype(np.float32),
                        lon=np.array([p[0] for p in pts]), lat=np.array([p[1] for p in pts]))


def usable(tot: np.ndarray) -> bool:
    return np.isnan(tot).mean() <= MAX_NAN_SHARE


def fetch(budget: float = 9000, spacing_s: float = 240, newest_first: bool = True, last: date | None = None,
          hours: float = 4.0) -> dict:
    """hours: stop starting new requests after this long (the workflow sets it so fetching ends by 17:15 Sri Lanka time)."""
    pts = lsv2_cells.points()
    t0 = time.monotonic()
    client = Client(budget=budget, min_interval=spacing_s)
    last = last or (date.today() - timedelta(days=1))
    days = [START + timedelta(days=i) for i in range((last - START).days + 1)]
    if newest_first:
        days = days[::-1]
    cache, added, stopped = {}, 0, None
    for d in days:
        if time.monotonic() - t0 > hours * 3600:
            stopped = "time limit reached; the rest waits for the next run"
            break
        ym = (d.year, d.month)
        if ym not in cache:
            cache[ym] = load_month(*ym)
        have = cache[ym].get(d)
        if have is not None and (usable(have) or d < last - timedelta(days=10)):
            continue
        try:
            tot = request(client, d, pts)
        except (BudgetExhausted, RateLimited) as e:
            stopped = str(e)
            break
        except (RuntimeError, ValueError) as e:
            log.warning("ECMWF run %s: %s", d, e)
            continue
        cache[ym][d] = tot
        save_month(*ym, cache[ym], pts)       # save after every run: a stopped job loses nothing
        added += 1
        log.info("ECMWF run %s: %d points, %.0f%% missing, district-mean %.1f mm",
                 d, len(tot), 100 * np.isnan(tot).mean(), np.nanmean(tot))
    stats = {"runs_written": added, "calls": client.spent, "stopped": stopped}
    log.info("ECMWF runs: %s", stats)
    return stats


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--budget", type=float, default=9000)
    ap.add_argument("--spacing", type=float, default=240)
    ap.add_argument("--hours", type=float, default=4.0)
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    print(fetch(a.budget, a.spacing, hours=a.hours))
