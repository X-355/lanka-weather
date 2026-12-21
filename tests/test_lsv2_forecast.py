"""Offline checks of the v2 forecast window (no network)."""
from datetime import date, datetime, timedelta

import numpy as np

from lankaweather import lsv2_forecast as f


def _hours(day, n=72):
    t = datetime(day.year, day.month, day.day, 1)
    return [(t + timedelta(hours=k)).strftime("%Y-%m-%dT%H:%M") for k in range(n)]


def test_window_is_32_hours_with_half_edges():
    d = date(2024, 6, 1)
    w = f.window_weights(d, _hours(d))
    assert abs(w.sum() - 32) < 1e-9
    assert (w > 0).sum() == 33 and sorted(set(w[w > 0])) == [0.5, 1.0]


def test_totals_and_missing_hour():
    d = date(2024, 6, 1)
    t = _hours(d)
    ok = {"hourly": {"time": t, "precipitation": [1.0] * len(t)}}
    gap = {"hourly": {"time": t, "precipitation": [1.0] * 20 + [None] + [1.0] * (len(t) - 21)}}
    out = f.window_totals(d, [ok, gap])
    assert out[0] == 32 and np.isnan(out[1])


def test_usable():
    a = np.zeros(100, np.float32); a[:5] = np.nan
    assert f.usable(a)
    a[:6] = np.nan
    assert not f.usable(a)
