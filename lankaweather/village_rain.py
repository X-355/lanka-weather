"""A rain forecast for every village square (experiments/village_rain/RULES.md, locked 29 Dec 2026).

Each 0.1° square that holds a listed village but no forecast point of its own gets a forecast, made with the method
already used for the 166 towns (predict.predict_places): same models, same five professional forecasts, same amounts.
Nothing is trained here. Runs after tonight's forecast is saved, in its own workflow, and writes only
data/village_rain_record/ and site/data/villages.json: if it fails, the forecast and every record are unaffected.

    python -m lankaweather.village_rain [--dry-run]      tonight's save (18:00-22:00 Sri Lanka time only)
    python -m lankaweather.village_rain --make-squares   writes config/village_squares.csv (done once, then fixed)
"""
from __future__ import annotations

import argparse
import json
import logging
import math
import time
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import lightgbm as lgb
import numpy as np
import pandas as pd

from . import amounts, livenwp
from .config import MODELS, ROOT, SITE_DATA
from .features import build_points
from .fetch import fetch_live, fetch_live_places
from .http import Client
from .predict import add_hybrid

log = logging.getLogger(__name__)
TZ = ZoneInfo("Asia/Colombo")
SQUARES = ROOT / "config" / "village_squares.csv"
REC = ROOT / "data" / "village_rain_record"
SITE = SITE_DATA / "villages.json"
SWITCH = ROOT / "config" / "village_rain.on"   # delete this file to switch the nightly save off
FIELDS = ["p_rain", "p_10", "p_25", "p_heavy"]
CHUNK, PAUSE = 50, 35          # Open-Meteo allows 600 weighted calls a minute; 50 squares cost about 300


def square_of(lat: float, lon: float) -> str:
    """'71_798' = 7.1-7.2 N, 79.8-79.9 E: the same squares as NASA IMERG. The website uses the same sum (weather.js)."""
    return f"{math.floor(lat * 10 + 1e-9)}_{math.floor(lon * 10 + 1e-9)}"


def km(a, b, c, d) -> float:
    return math.hypot((a - c) * 111, (b - d) * 111 * math.cos(math.radians(a)))


def make_squares() -> pd.DataFrame:
    rows = json.loads((SITE_DATA / "gazetteer.json").read_text())["rows"]
    f = json.loads((SITE_DATA / "forecast.json").read_text())
    towns = json.loads((SITE_DATA / "meta.json").read_text())["towns"]
    own = {square_of(p["lat"], p["lon"]) for p in f["places"]} | {square_of(t["lat"], t["lon"]) for t in towns}
    by = defaultdict(list)
    for r in rows:
        by[square_of(r[5], r[6])].append(r)
    out = [{"name": k, "district": Counter(r[3] for r in v).most_common(1)[0][0],
            "lat": round(sum(r[5] for r in v) / len(v), 4), "lon": round(sum(r[6] for r in v) / len(v), 4), "villages": len(v)}
           for k, v in sorted(by.items()) if k not in own]
    df = pd.DataFrame(out)
    df.to_csv(SQUARES, index=False)
    return df


def forecast(districts: pd.DataFrame, live: pd.DataFrame, pts: pd.DataFrame, issue: pd.Timestamp, nwp) -> pd.DataFrame:
    """The method of predict.predict_places, for any points (a test checks the two give the same numbers)."""
    meta = json.loads((MODELS / "metadata.json").read_text())
    districts = districts[districts["town"].isin(meta["towns"])]
    feat = build_points(districts, live, pts)
    today = feat[feat["date"] == issue].copy()
    X = today.reindex(columns=meta["features"])
    today["p_rain"] = lgb.Booster(model_file=str(MODELS / "rain.txt")).predict(X)
    today["p_heavy"] = lgb.Booster(model_file=str(MODELS / "heavy.txt")).predict(X)
    today = add_hybrid(today.assign(key=today["town"]), nwp)
    return amounts.add(today, today, amounts.load())


def shown_without(f: dict, lat: float, lon: float, district: str) -> tuple[str, dict]:
    """What the site shows without this forecast: the nearest forecast town within 8 km, else the district."""
    d, p = min(((km(lat, lon, p["lat"], p["lon"]), p) for p in f["places"]), key=lambda x: x[0])
    if d < 8:
        return p["name"], p
    return f"district:{district}", next(t for t in f["towns"] if t["town"] == district)


def run(dry: bool = False) -> dict:
    now = datetime.now(TZ)
    target = (now + timedelta(days=1)).date().isoformat()
    say = lambda result, **k: {"at": now.isoformat(timespec="seconds"), "target_date": target, "dry_run": dry, "result": result, **k}
    path = REC / f"{target}.json"
    if not (18 <= now.hour < 22):
        return say("outside 18:00-22:00, nothing saved")
    if not dry and not SWITCH.exists():
        return say("switched off, nothing saved")
    if path.exists():
        return say("already saved")
    f = json.loads((SITE_DATA / "forecast.json").read_text())
    if f["target_date"] != target or not f.get("places"):
        return say("tonight's forecast isn't there yet, nothing saved")
    pts = pd.read_csv(SQUARES)
    issue = pd.Timestamp(now.date())
    districts = fetch_live(Client(budget=400))
    client, nclient, live, nwp = Client(budget=3600), Client(budget=1100), [], []
    for i in range(0, len(pts), CHUNK):
        part = pts.iloc[i:i + CHUNK]
        if i:
            time.sleep(PAUSE)
        live.append(fetch_live_places(client, part))
        nwp.append(livenwp.deterministic(nclient, part.rename(columns={"name": "key"})[["key", "lat", "lon"]], pd.Timestamp(target)))
    t = forecast(districts, pd.concat(live, ignore_index=True), pts, issue, pd.concat(nwp, ignore_index=True)).set_index("town")
    if datetime.now(TZ).hour >= 22 or datetime.now(TZ).date() != now.date():
        return say("finished after 22:00, nothing saved")
    val = lambda x: None if x is None or pd.isna(x) else round(float(x), 4)
    sq = {}
    for r in pts.itertuples():
        if r.name not in t.index or pd.isna(t.at[r.name, "p_rain"]) or pd.isna(t.at[r.name, "p_10"]):
            continue
        src, b = shown_without(f, r.lat, r.lon, r.district)
        sq[r.name] = {"own": [val(t.at[r.name, c]) for c in FIELDS], "without": [val(b.get(c)) for c in FIELDS],
                      "without_from": src, "method": t.at[r.name, "method"]}
    saved_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    info = say("dry run" if dry else "saved", squares=len(sq), of=len(pts), methods=dict(Counter(v["method"] for v in sq.values())),
               weight=round(client.spent + nclient.spent),
               mean_difference={c: round(float(np.mean([abs(v["own"][i] - v["without"][i]) for v in sq.values()])), 3) for i, c in enumerate(FIELDS[:2])})
    if len(sq) < 0.9 * len(pts):
        return {**info, "result": "too few squares came back, nothing saved"}
    if not dry:
        REC.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({"saved_at": saved_at, "target_date": target, "forecast_issued_at": f["issued_at"],
                                    "model_version": f["model_version"], "fields": FIELDS, "squares": sq}, separators=(",", ":")) + "\n")
        SITE.write_text(json.dumps({"target_date": target, "saved_at": saved_at, "fields": FIELDS,
                                    "squares": {k: v["own"] for k, v in sq.items()}}, separators=(",", ":")) + "\n")
    else:
        print("sample:", {k: sq[k] for k in list(sq)[:3]})
    return info


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--make-squares", action="store_true")
    a = ap.parse_args()
    if a.make_squares:
        d = make_squares()
        print(len(d), "squares,", d["villages"].sum(), "villages")
    else:
        print(json.dumps(run(dry=a.dry_run)))
