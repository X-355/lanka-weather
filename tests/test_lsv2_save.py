"""Offline checks of the landslide v2 evening save: it never writes outside its window or without frozen models,
never raises, and a failure is logged as a missing evening."""
from datetime import datetime, timedelta, timezone

import numpy as np
import pandas as pd

from lankaweather import lsv2_save as S


def _at(h):
    return datetime(2027, 1, 10, h, 30, tzinfo=timezone(timedelta(hours=5, minutes=30)))


def _paths(tmp_path, monkeypatch):
    monkeypatch.setattr(S, "REC", tmp_path)
    monkeypatch.setattr(S, "CHANCES", tmp_path / "chances.jsonl")
    monkeypatch.setattr(S, "SAVELOG", tmp_path / "save_log.jsonl")
    monkeypatch.setattr(S, "MODEL", tmp_path / "model.json")


def test_outside_window_writes_nothing(tmp_path, monkeypatch):
    _paths(tmp_path, monkeypatch)
    monkeypatch.setattr(S, "now_slt", lambda: _at(16))
    assert S.main() == 0 and not list(tmp_path.iterdir())


def test_no_frozen_model_writes_nothing(tmp_path, monkeypatch):
    _paths(tmp_path, monkeypatch)
    monkeypatch.setattr(S, "now_slt", lambda: _at(19))
    assert S.main() == 0 and not list(tmp_path.iterdir())


def test_failure_is_logged_as_missing_never_raised(tmp_path, monkeypatch):
    _paths(tmp_path, monkeypatch)
    (tmp_path / "model.json").write_text("{}")
    monkeypatch.setattr(S, "now_slt", lambda: _at(19))
    monkeypatch.setattr(S, "build_line", lambda D: (_ for _ in ()).throw(RuntimeError("NASA down")))
    assert S.main() == 0
    assert not (tmp_path / "chances.jsonl").exists()
    log = (tmp_path / "save_log.jsonl").read_text()
    assert '"missing"' in log and "NASA down" in log


def test_saves_once_per_day(tmp_path, monkeypatch):
    _paths(tmp_path, monkeypatch)
    (tmp_path / "model.json").write_text("{}")
    monkeypatch.setattr(S, "now_slt", lambda: _at(19))
    line = {"target_day": "2027-01-11", "forecast_status": "ok", "nbri_status": "ok", "model_1": {}}
    monkeypatch.setattr(S, "build_line", lambda D: dict(line))
    S.main()
    S.main()
    assert len((tmp_path / "chances.jsonl").read_text().splitlines()) == 1


def test_chances_formula():
    m = {"features": ["a", "b"], "scaler_mean": [1.0, 0.0], "scaler_scale": [2.0, 1.0], "coef": [1.0, -1.0], "intercept": 0.5}
    f = pd.DataFrame({"district": ["x", "y"], "a": [3.0, 1.0], "b": [0.0, 2.0]})
    p = S.chances(m, f)
    assert abs(p["x"] - 1 / (1 + np.exp(-1.5))) < 1e-6 and abs(p["y"] - 1 / (1 + np.exp(1.5))) < 1e-6


def test_nbri_failure_is_only_a_note(monkeypatch):
    def boom(*a, **k):
        raise OSError("certificate verify failed")
    monkeypatch.setattr(S.requests, "get", boom)
    res, status = S.nbri_at_16(datetime(2027, 1, 11).date())
    assert res is None and status.startswith("unavailable")
