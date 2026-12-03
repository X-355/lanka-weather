"""Soil moisture + multi-day rain landslide test (research only; changes nothing on the site).

    python experiments/landslide_soil.py records   # landslide records -> data/experiments/landslide/records.csv
    python experiments/landslide_soil.py soil      # ERA5 soil moisture at the 13 district points (resumable)
    python experiments/landslide_soil.py test      # the test fixed in experiments/landslide_soil_RULES.md

Sources: DesInventar Sri Lanka (Disaster Management Centre's disaster records, desinventar.net export), NASA Global
Landslide Catalog (COOLR reports layer), Open-Meteo ERA5 soil moisture (0-7, 7-28, 28-100 cm) and the site's ERA5
daily rain already in data/raw/era5.
"""
from __future__ import annotations

import io
import json
import logging
import sys
import xml.etree.ElementTree as ET
import zipfile
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lankaweather.config import load_config, towns  # noqa: E402
from lankaweather.http import BudgetExhausted, Client, RateLimited, openmeteo_weight  # noqa: E402
from lankaweather.landslide import PRONE  # noqa: E402

log = logging.getLogger("landslide_soil")
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/experiments/landslide"
SOIL = OUT / "soil"
UA = {"User-Agent": "lanka-weather/0.1 (+https://github.com/X-355/lanka-weather)"}
TYPES = {"LANDSLIDE", "CUTTING FAILURE", "ROCK FALL", "EARTH SLIP"}
DI_ZIP = "https://www.desinventar.net/DesInventar/download/DI_export_lka.zip"
COOLR = "https://gis.earthdata.nasa.gov/portal/rest/services/Landslides/COOLR_Reports_Points/FeatureServer/0/query"
SM = ["soil_moisture_0_to_7cm", "soil_moisture_7_to_28cm", "soil_moisture_28_to_100cm"]
SOIL_START = date(2000, 1, 1)


def _district_codes(z: zipfile.ZipFile) -> dict:
    """DesInventar district code -> our town key, from the export's own district table (ditric.dbf)."""
    from dbfread import DBF
    Path("/tmp/ditric.dbf").write_bytes(z.read("ditric.dbf"))
    keys = {t.key for t in towns()}
    out = {}
    for rec in DBF("/tmp/ditric.dbf"):
        k = rec["DISTRICT_N"].strip().lower().replace(" ", "_").replace("moneragala", "monaragala")
        if k in keys:
            out[rec["dis_code"].strip()] = k
    return out


def records() -> pd.DataFrame:
    s = requests.Session(); s.headers.update(UA)
    rows = []
    # DesInventar: stream the 1.2 GB XML inside the zip, keep slope-failure records with a full date.
    z = zipfile.ZipFile(io.BytesIO(s.get(DI_ZIP, timeout=600).content))
    codes = _district_codes(z)
    n_all = 0
    with z.open("DI_export_lka.xml") as f:
        for _, el in ET.iterparse(f, events=("end",)):
            if el.tag != "TR":
                continue
            ev = el.findtext("evento")
            if ev is not None:
                n_all += 1
                if ev.strip().upper() in TYPES:
                    try:
                        d = date(int(el.findtext("fechano")), int(el.findtext("fechames")), int(el.findtext("fechadia")))
                    except (TypeError, ValueError):
                        d = None
                    dist = codes.get((el.findtext("level1") or "").strip())
                    if d and dist:
                        rows.append({"date": d.isoformat(), "district": dist, "source": "DesInventar", "type": ev.strip().upper(),
                                     "deaths": el.findtext("muertos") or "", "place": (el.findtext("lugar") or "").strip()})
            el.clear()
    log.info("DesInventar: %d records read, %d slope failures with a date and district", n_all, len(rows))
    # NASA Global Landslide Catalog (COOLR reports), Sri Lanka box; district = nearest district point is not good enough,
    # so use the district polygons from the DesInventar export (ditric.shp).
    import shapefile
    from shapely.geometry import Point, shape
    for n in ("shp", "shx", "dbf"):
        Path(f"/tmp/ditric.{n}").write_bytes(z.read(f"ditric.{n}"))
    sf = shapefile.Reader("/tmp/ditric.shp")
    polys = [(codes.get(r.record["dis_code"].strip()), shape(r.shape.__geo_interface__)) for r in sf.shapeRecords()]
    q = {"where": "1=1", "geometry": "79.5,5.8,82.0,9.9", "geometryType": "esriGeometryEnvelope", "inSR": 4326,
         "spatialRel": "esriSpatialRelIntersects", "outFields": "*", "returnGeometry": "true", "outSR": 4326, "f": "json"}
    feats = s.get(COOLR, params=q, timeout=300).json().get("features", [])
    for ft in feats:
        a, g = ft["attributes"], ft.get("geometry") or {}
        if a.get("event_date") is None or g.get("x") is None:
            continue
        p = Point(g["x"], g["y"])
        dist = next((k for k, poly in polys if k and poly.contains(p)), None)
        if dist:
            d = pd.Timestamp(a["event_date"], unit="ms").date()
            rows.append({"date": d.isoformat(), "district": dist, "source": "NASA GLC", "type": (a.get("landslide_category") or "").upper(),
                         "deaths": a.get("fatality_count") or "", "place": (a.get("location_description") or "")[:80],
                         "trigger": a.get("landslide_trigger") or "", "accuracy": a.get("location_accuracy") or ""})
    log.info("NASA GLC: %d Sri Lanka reports, %d placed in a district", len(feats), sum(r["source"] == "NASA GLC" for r in rows))
    df = pd.DataFrame(rows).sort_values(["date", "district"])
    OUT.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT / "records.csv", index=False)
    return df


def summary(df: pd.DataFrame) -> dict:
    df = df.assign(year=pd.to_datetime(df["date"]).dt.year)
    dd = df[df["district"].isin(PRONE)].drop_duplicates(["date", "district"])
    return {"records": len(df), "prone_district_days": len(dd),
            "by_source": df.groupby("source").size().to_dict(),
            "district_days_by_year": dd.groupby("year").size().to_dict(),
            "by_district": dd.groupby("district").size().to_dict()}


def soil(budget: float = 4500) -> dict:
    """ERA5 soil moisture at the 13 landslide-prone district points: the value at 00:00 local time of each day (how wet
    the ground is before the day's rain) and the day mean. One file per district and year; past years fetched once."""
    cfg = load_config()
    client = Client(budget=budget)
    end = date.today() - timedelta(days=cfg["data"]["archive_delay_days"])
    stats = {"fetched": 0, "skipped": 0, "stopped": None}
    try:
        for t in towns():
            if t.key not in PRONE:
                continue
            d = SOIL / t.key
            d.mkdir(parents=True, exist_ok=True)
            for year in range(SOIL_START.year, end.year + 1):
                y0, y1 = date(year, 1, 1), min(end, date(year, 12, 31))
                p = d / f"{year}.parquet"
                if p.exists() and pd.read_parquet(p, columns=["date"])["date"].max() >= pd.Timestamp(y1):
                    stats["skipped"] += 1
                    continue
                j = client.get_json("https://archive-api.open-meteo.com/v1/archive", {
                    "latitude": t.lat, "longitude": t.lon, "start_date": y0.isoformat(), "end_date": y1.isoformat(),
                    "hourly": ",".join(SM), "timezone": cfg["timezone"], "models": cfg["data"]["archive_model"]},
                    weight=openmeteo_weight(len(SM), (y1 - y0).days + 1))
                h = pd.DataFrame(j["hourly"]); h["time"] = pd.to_datetime(h["time"])
                h["date"] = h["time"].dt.normalize()
                at0 = h[h["time"].dt.hour == 0].set_index("date")[SM].add_suffix("_00")
                mean = h.groupby("date")[SM].mean().add_suffix("_mean")
                out = at0.join(mean, how="outer").reset_index()
                out.to_parquet(p, index=False)
                stats["fetched"] += 1
                log.info("soil %s %d: %d days", t.key, year, len(out))
    except (BudgetExhausted, RateLimited) as e:
        stats["stopped"] = str(e)
        log.warning("stopping soil fetch early: %s (will resume next run)", e)
    return stats


def site() -> dict:
    """site/data/landslide_soil.json: the test result, each district's point, and its soil-moisture record (00:00 values,
    2000 to now) as 5%-step quantiles by month and layer, so the page can say how wet the ground is for the time of year."""
    rep = json.loads((ROOT / "reports/experiments/landslide_soil.json").read_text())
    m = rep["main"]
    clim, points = {}, {}
    for t in towns():
        if t.key not in PRONE:
            continue
        points[t.key] = [t.lat, t.lon]
        s = pd.concat(pd.read_parquet(p) for p in sorted((SOIL / t.key).glob("*.parquet")))
        s["m"] = pd.to_datetime(s["date"]).dt.month
        clim[t.key] = {c: {int(mo): [round(float(v), 4) for v in np.nanquantile(g[f"{c}_00"], np.linspace(0, 1, 21))]
                           for mo, g in s.groupby("m")} for c in SM}
    out = {"test": {"passed": rep["passed"], "checks": rep["checks"], "test_events": m["test_events"], "train_events": m["train_events"],
                    "cutoff": m["cutoff"], "end": m["end"], "auc_rain_only": round(m["auc_rain_only"], 3),
                    "auc_soil_rain": round(m["auc_soil_rain"], 3), "auc_diff_95": [round(x, 3) for x in m["auc_diff_95"]],
                    "nbro_event_days_flagged": round(m["nbro_75mm"]["event_days_flagged"], 3), "generated_at": rep["generated_at"]},
           "since": SOIL_START.year, "layers": SM, "points": points, "clim": clim}
    (ROOT / "site/data/landslide_soil.json").write_text(json.dumps(out, separators=(",", ":")))
    return out["test"]


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "records":
        print(json.dumps(summary(records()), indent=1))
    elif cmd == "soil":
        print(json.dumps(soil(float(sys.argv[2]) if len(sys.argv) > 2 else 4500)))
    elif cmd == "site":
        print(json.dumps(site()))
    elif cmd == "test":
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from landslide_soil_test import main  # noqa: E402  (written separately, after the rules)
        main()
    else:
        sys.exit(__doc__)
