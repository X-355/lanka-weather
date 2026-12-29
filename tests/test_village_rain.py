"""The village squares use the towns' method: same inputs, same numbers. And the squares list is what the rules say."""
import json

import numpy as np
import pandas as pd
import pytest

from lankaweather import village_rain as v
from lankaweather.config import MODELS, SITE_DATA


def test_square_id_matches_the_website():
    assert v.square_of(7.11, 79.8902) == "71_798"
    assert v.square_of(7.2, 80.0) == "72_800"      # an edge belongs to the square above it


def test_squares_list():
    d = pd.read_csv(v.SQUARES)
    assert len(d) == 466 and d["villages"].sum() == 10401 and d["name"].is_unique
    assert all(v.square_of(a, b) == n for n, a, b in zip(d["name"], d["lat"], d["lon"]))


@pytest.mark.skipif(not (MODELS / "metadata.json").exists(), reason="no trained model")
def test_same_numbers_as_the_town_method():
    from lankaweather import predict
    from lankaweather.fetch import load_history, load_places
    try:
        hist = load_history()
    except FileNotFoundError:
        pytest.skip("no weather history")
    issue = hist["date"].max()
    live = hist[hist["date"] > issue - pd.Timedelta(days=45)].copy()
    meta = json.loads((MODELS / "metadata.json").read_text())
    towns = {p["name"]: p for p in predict.predict_places(live, issue, meta, offline=True)}
    pts = load_places()
    pts = pts[pts["district"].isin(meta["towns"])]
    parts = []
    for r in pts.itertuples():
        d = live[live["town"] == r.district].copy()
        d["town"], d["elevation"] = r.name, np.nan
        parts.append(d)
    out = v.forecast(live, pd.concat(parts, ignore_index=True), pts, issue, None).set_index("town")
    assert len(out) == len(towns) > 100
    for n, p in towns.items():
        assert round(float(out.at[n, "p_rain"]), 3) == p["p_rain"]
        assert round(float(out.at[n, "p_heavy"]), 4) == p["p_heavy"]
        assert (p["p_10"] is None) == bool(pd.isna(out.at[n, "p_10"]))


def test_what_the_site_shows_without_it():
    f = json.loads((SITE_DATA / "forecast.json").read_text())
    assert v.shown_without(f, 7.11, 79.8902, "gampaha")[0] == "Seeduwa"
    name, row = v.shown_without(f, 5.0, 79.0, "puttalam")   # far out at sea: nothing within 8 km
    assert name == "district:puttalam" and row["town"] == "puttalam"
