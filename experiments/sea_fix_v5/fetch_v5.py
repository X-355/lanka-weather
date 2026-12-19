"""Sea fix v5 data (rules: RULES.md here): measured coastal winds and the MJO index.

- Airport reports (METAR), hourly, from the Iowa Environmental Mesonet (IEM) archive, six Sri Lankan airports.
  Daily value = highest reported sustained wind in the Sri Lanka day, km/h; needs >= 12 reports that day.
- Synoptic stations from NOAA GSOD (public AWS bucket, ids 434...): daily max sustained wind (MXSPD), km/h.
- MJO: Bureau of Meteorology RMM index (RMM1, RMM2, phase, amplitude).

Standard library only (runs on a plain GitHub runner). Writes data/stations_daily.csv.gz and data/mjo.csv.
"""
from __future__ import annotations

import csv
import gzip
import io
import math
import re
import sys
import time
import urllib.request
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "data"
UA = {"User-Agent": "Sri Lanka Weather Lab research (github.com/X-355/lanka-weather)"}
SLT = timezone(timedelta(hours=5, minutes=30))
AIRPORTS = ["VCBI", "VCCC", "VCCT", "VCCB", "VCCJ", "VCRI"]
YEARS = [2024, 2025, 2026]
KT = 1.852


def get(url: str, tries: int = 4, timeout: int = 120) -> bytes:
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print(f"  retry {i + 1} for {url[:90]}: {e}", file=sys.stderr)
            time.sleep(10 * (i + 1))
    raise RuntimeError(f"failed: {url}")


def metar() -> list[dict]:
    rows = []
    for st in AIRPORTS:
        byday: dict[str, list[float]] = defaultdict(list)
        meta = {}
        for y in YEARS:
            url = ("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?"
                   f"station={st}&data=sknt&year1={y}&month1=1&day1=1&year2={y + 1}&month2=1&day2=1"
                   "&tz=Etc%2FUTC&format=onlycomma&latlon=yes&elev=no&missing=M&trace=T&direct=no"
                   "&report_type=3&report_type=4")
            try:
                txt = get(url).decode("utf-8", "replace")
            except RuntimeError as e:
                print(f"METAR {st} {y}: {e}")
                continue
            n = 0
            for r in csv.DictReader(io.StringIO(txt)):
                if r.get("sknt") in (None, "", "M"):
                    continue
                try:
                    t = datetime.strptime(r["valid"], "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).astimezone(SLT)
                    v = float(r["sknt"]) * KT
                except (ValueError, KeyError):
                    continue
                meta = {"lat": r.get("lat"), "lon": r.get("lon")}
                byday[t.date().isoformat()].append(v)
                n += 1
            print(f"METAR {st} {y}: {n} reports")
            time.sleep(3)
        for d, vs in byday.items():
            rows.append({"source": "metar", "station": st, "name": st, "lat": meta.get("lat"), "lon": meta.get("lon"),
                         "date": d, "wind_max_kmh": round(max(vs), 1) if len(vs) >= 12 else "", "n_reports": len(vs)})
    return rows


def gsod() -> list[dict]:
    rows = []
    for y in YEARS:
        try:
            listing = get(f"https://noaa-gsod-pds.s3.amazonaws.com/?list-type=2&prefix={y}/434").decode()
        except RuntimeError as e:
            print(f"GSOD list {y}: {e}")
            continue
        keys = re.findall(r"<Key>([^<]+)</Key>", listing)
        print(f"GSOD {y}: {len(keys)} Sri Lankan station files")
        for k in keys:
            try:
                txt = get(f"https://noaa-gsod-pds.s3.amazonaws.com/{k}").decode("utf-8", "replace")
            except RuntimeError as e:
                print(f"GSOD {k}: {e}")
                continue
            for r in csv.DictReader(io.StringIO(txt)):
                try:
                    v = float(r["MXSPD"])
                except (ValueError, KeyError):
                    continue
                rows.append({"source": "gsod", "station": r["STATION"], "name": (r.get("NAME") or "").strip(),
                             "lat": r.get("LATITUDE"), "lon": r.get("LONGITUDE"), "date": r["DATE"],
                             "wind_max_kmh": "" if v >= 999 else round(v * KT, 1), "n_reports": ""})
    return rows


def mjo() -> list[dict]:
    for url in ("https://www.bom.gov.au/climate/mjo/graphics/rmm.74toRealtime.txt",
                "http://www.bom.gov.au/climate/mjo/graphics/rmm.74toRealtime.txt"):
        try:
            txt = get(url, tries=3).decode("utf-8", "replace")
            break
        except RuntimeError as e:
            print(f"MJO {url}: {e}")
            txt = ""
    rows = []
    for line in txt.splitlines():
        p = line.split()
        if len(p) < 7 or not p[0].isdigit():
            continue
        y, m, d = int(p[0]), int(p[1]), int(p[2])
        if y < 2023:
            continue
        r1, r2, ph, amp = float(p[3]), float(p[4]), int(p[5]), float(p[6])
        if abs(r1) > 900 or abs(r2) > 900:
            continue
        rows.append({"date": f"{y:04d}-{m:02d}-{d:02d}", "rmm1": r1, "rmm2": r2, "phase": ph, "amplitude": amp})
    print(f"MJO: {len(rows)} days" + (f", {rows[0]['date']} to {rows[-1]['date']}" if rows else " (none: M2 runs without it)"))
    return rows


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rows = metar() + gsod()
    with gzip.open(OUT / "stations_daily.csv.gz", "wt", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["source", "station", "name", "lat", "lon", "date", "wind_max_kmh", "n_reports"])
        w.writeheader(); w.writerows(rows)
    print(f"stations_daily: {len(rows)} station-days")
    m = mjo()
    if m:
        with open(OUT / "mjo.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["date", "rmm1", "rmm2", "phase", "amplitude"])
            w.writeheader(); w.writerows(m)


if __name__ == "__main__":
    main()
