"""Landslide test v2: model inputs per district and target day D, exactly as RULES.md ("Inputs", "Missing data").

Everything is known by 16:00 Sri Lanka time on D−1 (= 10:30 UTC on D−1). IMERG UTC day u runs 05:30 SLT on u to 05:30
SLT on u+1; it is stored as daily[u] (48 half-hours) and morning[u] (00:00–10:30 UTC, 21 half-hours, with the number
found). Windows ending 10:30 UTC on D−1:
  r24  = (daily[D−2] − morning[D−2]) + morning[D−1]
  r72  = (daily[D−4] − morning[D−4]) + daily[D−3] + daily[D−2] + morning[D−1]
  r7   = (daily[D−8] − morning[D−8]) + daily[D−7 … D−2] + morning[D−1]
  r28  = the 28 days before r7: (daily[D−36] − morning[D−36]) + daily[D−35 … D−9] + morning[D−8]
Missing data (the rules): more than 2 of D−1's 21 morning files missing, any of the last 7 IMERG days (D−8 … D−2)
missing, or more than 3 of the 28 earlier days (D−36 … D−9) missing → no value (no save, no training row). Within those
limits each window is scaled up by (half-hours expected / half-hours found).
District values are area-weighted means over the district's cells (lsv2_cells), ignoring cells with no data.
"""
from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pandas as pd

from . import imerg_grid, lsv2_cells, lsv2_forecast

DISTRICTS = list(lsv2_cells.load().keys())          # the 13 prone districts, in PRONE order
FEAT_RAIN = ["l_r24", "l_r72", "l_r7", "l_r28"]
HH_DAY, HH_MORN = 48, 21


def _weights():
    cells = lsv2_cells.load()
    nlon, nlat = imerg_grid.NLON, imerg_grid.NLAT
    W = np.zeros((len(DISTRICTS), nlon, nlat))
    for k, d in enumerate(DISTRICTS):
        for i, j, _lon, _lat, w in cells[d]:
            W[k, i, j] = w
    return W


def imerg_district_days(start: date, end: date) -> pd.DataFrame:
    """One row per UTC day: district daily and morning totals (mm), morning file count, daily present."""
    W = _weights()
    rows = []
    y, m = start.year, start.month
    while (y, m) <= (end.year, end.month):
        for d, (dl, mo, n) in imerg_grid.load_month(y, m).items():
            if not (start <= d <= end):
                continue
            a, b = imerg_grid.from_u16(dl), imerg_grid.from_u16(mo)
            rec = {"day": d, "n_hh": n}
            for k, dist in enumerate(DISTRICTS):
                w = W[k]
                ok = np.isfinite(a) & (w > 0)
                rec[f"day_{dist}"] = float((a[ok] * w[ok]).sum() / w[ok].sum()) if ok.any() else np.nan
                okb = np.isfinite(b) & (w > 0)
                rec[f"morn_{dist}"] = float((b[okb] * w[okb]).sum() / w[okb].sum()) if (okb.any() and n > 0) else np.nan
            rows.append(rec)
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    cols = ["day", "n_hh"] + [f"{k}_{d}" for d in DISTRICTS for k in ("day", "morn")]
    df = pd.DataFrame(rows, columns=cols)          # same shape when no day is stored yet
    return df.set_index("day").sort_index()


def rain_windows(days: pd.DataFrame, D: date) -> dict | None:
    """Rain windows for target day D for every district, or None if the missing-data rules say no value."""
    def get(u):
        return days.loc[u] if u in days.index else None
    t = D - timedelta(days=1)
    today = get(t)
    if today is None or today["n_hh"] < HH_MORN - 2:
        return None
    last7 = [get(D - timedelta(days=k)) for k in range(2, 9)]            # D−2 … D−8
    if any(x is None for x in last7):
        return None
    early = [get(D - timedelta(days=k)) for k in range(9, 37)]           # D−9 … D−36
    if sum(x is None for x in early) > 3:
        return None
    out = {}
    for dist in DISTRICTS:
        def part(row, kind):                                             # (mm, half-hours found, half-hours expected)
            if row is None:
                return 0.0, 0, (HH_DAY if kind == "day" else HH_MORN)
            if kind == "day":
                v = row[f"day_{dist}"]
                return (0.0, 0, HH_DAY) if not np.isfinite(v) else (v, HH_DAY, HH_DAY)
            v, n = row[f"morn_{dist}"], int(row["n_hh"])
            return (0.0, 0, HH_MORN) if (not np.isfinite(v) or n == 0) else (v, n, HH_MORN)

        def after_morning(row):                                          # daily − morning: 10:30 UTC → 24:00 UTC
            if row is None:
                return 0.0, 0, HH_DAY - HH_MORN
            dv, mv, n = row[f"day_{dist}"], row[f"morn_{dist}"], int(row["n_hh"])
            if not np.isfinite(dv) or n < HH_MORN or not np.isfinite(mv):
                return 0.0, 0, HH_DAY - HH_MORN                          # cannot split a day without a full morning
            return max(0.0, dv - mv), HH_DAY - HH_MORN, HH_DAY - HH_MORN

        def window(first_day_back, n_full_days, morning_day_back):
            pieces = [after_morning(get(D - timedelta(days=first_day_back)))]
            pieces += [part(get(D - timedelta(days=k)), "day")
                       for k in range(first_day_back - 1, first_day_back - 1 - n_full_days, -1)]
            pieces.append(part(get(D - timedelta(days=morning_day_back)), "morn"))
            mm = sum(p[0] for p in pieces)
            got = sum(p[1] for p in pieces)
            exp = sum(p[2] for p in pieces)
            return mm * exp / got if got else np.nan, exp - got

        r24, m24 = window(2, 0, 1)
        r72, m72 = window(4, 2, 1)
        r7, m7 = window(8, 6, 1)
        r28, m28 = window(36, 27, 8)
        out[dist] = {"r24": r24, "r72": r72, "r7": r7, "r28": r28, "missing_halfhours": int(m24 + m72 + m7 + m28)}
    return out


def forecast_district(run_day: date, month_cache: dict | None = None) -> dict | None:
    """Model 2's forecast input: district means of the 32 h window total from the 00 UTC run of run_day (= D−1)."""
    cache = month_cache if month_cache is not None else {}
    ym = (run_day.year, run_day.month)
    if ym not in cache:
        cache[ym] = lsv2_forecast.load_month(*ym)
    tot = cache[ym].get(run_day)
    if tot is None or not lsv2_forecast.usable(tot):
        return None
    return forecast_from_totals(tot)


def forecast_from_totals(tot) -> dict:
    """District means (same cell weights as IMERG) of one run's window totals at the sample points."""
    pts = lsv2_cells.points()
    pidx = {p: n for n, p in enumerate(pts)}
    cells = lsv2_cells.load()
    out = {}
    for dist in DISTRICTS:
        num = den = 0.0
        for _i, _j, lon, lat, w in cells[dist]:
            v = tot[pidx[(lon, lat)]]
            if np.isfinite(v):
                num += v * w
                den += w
        out[dist] = num / den if den else np.nan
    return out


def season(D: date) -> tuple[float, float]:
    doy = D.timetuple().tm_yday
    return float(np.sin(2 * np.pi * doy / 365.25)), float(np.cos(2 * np.pi * doy / 365.25))


def table(start: date, end: date, with_forecast: bool) -> pd.DataFrame:
    """Feature rows (one per district and target day D in [start, end]) that the missing-data rules allow."""
    days = imerg_district_days(start - timedelta(days=37), end)
    fc_cache: dict = {}
    rows = []
    D = start
    while D <= end:
        rw = rain_windows(days, D)
        fc = forecast_district(D - timedelta(days=1), fc_cache) if with_forecast else None
        if rw is not None:
            s, c = season(D)
            for dist in DISTRICTS:
                r = rw[dist]
                rec = {"date": D.isoformat(), "district": dist, "sin": s, "cos": c,
                       "missing_halfhours": r["missing_halfhours"]}
                for k in ("r24", "r72", "r7", "r28"):
                    rec["l_" + k] = float(np.log1p(max(0.0, r[k]))) if np.isfinite(r[k]) else np.nan
                if with_forecast:
                    rec["l_fc"] = float(np.log1p(max(0.0, fc[dist]))) if (fc and np.isfinite(fc[dist])) else np.nan
                rows.append(rec)
        D += timedelta(days=1)
    return pd.DataFrame(rows)
