"""Landslide test v2: which 0.1° IMERG cells lie in each landslide-prone district, and how much of each.

Weights = area of (cell ∩ district) / area of district (in km², cos-latitude scaled), so they sum to 1 per district.
The same cell centres are used as the sample points of the ECMWF forecast (Open-Meteo returns the nearest model grid
point for each), so rain so far and forecast rain are averaged over the district the same way.
Written once to experiments/landslide_v2/district_cells.json (committed; frozen with the models).
"""
from __future__ import annotations

import json
import math

from shapely.geometry import box, shape

from .config import ROOT
from .imerg import LAT0, LAT1, LON0, LON1
from .landslide import PRONE

OUT = ROOT / "experiments" / "landslide_v2" / "district_cells.json"


def cell_lonlat(i: int, j: int) -> tuple[float, float]:
    """Grid offsets (i from LON0, j from LAT0) to the cell centre."""
    return round(-179.95 + 0.1 * (LON0 + i), 2), round(-89.95 + 0.1 * (LAT0 + j), 2)


def build() -> dict:
    gj = json.load(open(ROOT / "config" / "districts.geojson", encoding="utf-8"))
    polys = {f["properties"]["district"]: shape(f["geometry"]) for f in gj["features"]}
    missing = [d for d in PRONE if d not in polys]
    if missing:
        raise KeyError(f"districts not in districts.geojson: {missing}")
    out = {}
    for d in PRONE:
        p = polys[d]
        cells, tot = [], 0.0
        for i in range(LON1 - LON0 + 1):
            for j in range(LAT1 - LAT0 + 1):
                lon, lat = cell_lonlat(i, j)
                c = box(lon - 0.05, lat - 0.05, lon + 0.05, lat + 0.05)
                if not c.intersects(p):
                    continue
                a = c.intersection(p).area * math.cos(math.radians(lat))
                if a > 0:
                    cells.append([i, j, lon, lat, a])
                    tot += a
        out[d] = [[i, j, lon, lat, round(a / tot, 6)] for i, j, lon, lat, a in cells]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    json.dump(out, open(OUT, "w"), indent=0)
    return out


def load() -> dict:
    return json.load(open(OUT))


def points() -> list[tuple[float, float]]:
    """All distinct cell centres used by any prone district (forecast sample points)."""
    s = sorted({(c[2], c[3]) for cs in load().values() for c in cs})
    return s


if __name__ == "__main__":
    o = build()
    print({d: len(c) for d, c in o.items()}, "points:", len(points()))
