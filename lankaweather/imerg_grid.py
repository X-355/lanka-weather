"""NASA GPM IMERG *Early* rain on the full 0.1° grid over Sri Lanka, for Landslide test v2.

Why Early, not Final: the live record (experiments/landslide_v2) saves its chances in the evening, when only the
Early run (about 4 h behind) exists. The model must be fitted on the same product it will see live, so training uses
the Early archive too (NASA's V07 Early covers 2000 onward).

What is stored, for each UTC day d (Sri Lanka 05:30 on d to 05:30 on d+1):
  daily[d]   rain over the whole UTC day (daily Early file, GPM_3IMERGDE.07), mm
  morning[d] rain from 00:00 to 10:30 UTC on d = 05:30 to 16:00 Sri Lanka time (21 half-hour Early files,
             GPM_3IMERGHHE.07, rate mm/h × 0.5 h), mm: the sum over the files found, with their number in n_hh
From these, rain in any window ending 16:00 Sri Lanka time is exact. For example, the 24 h to 16:00 on day D is
  (daily[D-1] − morning[D-1]) + morning[D].

The grid is the same box as imerg.py (≈ 79.55–82.15 E, 5.55–10.25 N, 27 × 48 cells). Nothing is averaged here: turning
cells into DS division values (weighted by hazard area) happens later, in the experiment.

Files: data/raw/imerg_grid/YYYY-MM.npz with dates (UTC days), daily and morning (uint16, 0.1 mm; 65535 = missing) and
the number of half-hour files found (21 = complete). A day is stored only once its daily file exists; a day with
missing half-hour files keeps the sum of the files found (n_hh < 21) and is retried on later runs while recent.

Needs EARTHDATA_TOKEN (a GitHub secret). Run: python -m lankaweather.imerg_grid --hours 4.5
"""
from __future__ import annotations

import argparse
import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import numpy as np
import requests

from .config import ROOT
from .imerg import LAT0, LAT1, LON0, LON1, _session

log = logging.getLogger(__name__)
DIR = ROOT / "data" / "raw" / "imerg_grid"
BASE = "https://gpm1.gesdisc.eosdis.nasa.gov/opendap/GPM_L3"
DAILY_COLL, HH_COLL = "GPM_3IMERGDE.07", "GPM_3IMERGHHE.07"
START = date(2017, 11, 1)          # 2018-01-01 needs 7 + 28 days of rain before it
NLON, NLAT = LON1 - LON0 + 1, LAT1 - LAT0 + 1
N_HH = 21                          # 00:00–10:30 UTC
MISSING = 65535
WORKERS = 4


# ---------- parsing ----------
def parse_ascii(text: str, nlon: int = NLON, nlat: int = NLAT) -> np.ndarray | None:
    """OPeNDAP ASCII for a [time=1][lon][lat] precipitation slice: one row per longitude, one value per latitude.
    Rows look like 'precipitation.precipitation[...][...lon=79.55], 0.1, 0, ...' or '[0][3], 0.1, ...'.
    Any other shape is rejected (no guessing about axis order)."""
    rows = []
    for ln in text.splitlines():
        head = ln.split(",", 1)[0]
        if "]," in ln and ("precipitation" in head.lower() or re.match(r"^\[\d+\]\[\d+\]$", head.strip())):
            vals = [v for v in ln.rsplit("],", 1)[1].split(",") if v.strip()]
            try:
                rows.append([float(v) for v in vals])
            except ValueError:
                return None
    if len(rows) != nlon or any(len(r) != nlat for r in rows):
        return None
    a = np.array(rows, dtype=float)
    a[a < 0] = np.nan
    return a


def to_u16(a: np.ndarray) -> np.ndarray:
    out = np.full(a.shape, MISSING, dtype=np.uint16)
    ok = np.isfinite(a)
    out[ok] = np.clip(np.round(a[ok] * 10), 0, MISSING - 1).astype(np.uint16)
    return out


def from_u16(a: np.ndarray) -> np.ndarray:
    out = a.astype(float) / 10
    out[a == MISSING] = np.nan
    return out


# ---------- NASA requests ----------
class Fetcher:
    def __init__(self, s: requests.Session):
        self.s = s
        self.n = 0
        self._list: dict = {}
        self._hh_var: str | None = None

    def _get(self, url: str, timeout: int = 120) -> requests.Response:
        # Earthdata sometimes answers 401 for a moment during long runs (seen 22-23 Dec 2026 after ~45 min, with a
        # valid token): wait and retry before treating it as a real refusal.
        for wait in (20, 60, 0):
            self.n += 1
            r = self.s.get(url, timeout=timeout)
            if r.status_code not in (401, 403):
                return r
            if wait:
                log.warning("Earthdata answered %d; retrying in %d s", r.status_code, wait)
                time.sleep(wait)
        raise PermissionError(f"Earthdata refused the token ({r.status_code}); check EARTHDATA_TOKEN")

    def _listing(self, url: str, pattern: str) -> list[str]:
        if url not in self._list:
            r = self._get(url, timeout=60)
            self._list[url] = sorted(set(re.findall(pattern, r.text))) if r.ok else []
        return self._list[url]

    def daily(self, d: date) -> np.ndarray | None:
        names = self._listing(f"{BASE}/{DAILY_COLL}/{d.year}/{d.month:02d}/contents.html",
                              r'(3B-DAY-E\.MS[^"/<>]*?\.nc4)')
        names = [n for n in names if f".{d:%Y%m%d}-" in n]
        if not names:
            return None
        r = self._get(f"{BASE}/{DAILY_COLL}/{d.year}/{d.month:02d}/{names[-1]}.ascii?"
                      f"precipitation[0:0][{LON0}:{LON1}][{LAT0}:{LAT1}]")
        return parse_ascii(r.text) if r.ok else None

    def _var(self, url: str) -> str:
        """The half-hour HDF5 files may name the variable 'precipitation' or with its group ('Grid_precipitation').
        Read the dataset's structure once and pick the plain precipitation field."""
        if self._hh_var is None:
            r = self._get(url + ".dds", timeout=60)
            cands = re.findall(r"\b([A-Za-z_.]*precipitation)\[", r.text) if r.ok else []
            cands = [c for c in cands if not re.search(r"quality|error|probab|uncal|ir|mw", c.lower().replace("precipitation", ""))]
            if not cands:
                raise RuntimeError(f"no precipitation variable found in {url}.dds: {r.text[:300]!r}")
            self._hh_var = min(cands, key=len)
            log.info("IMERG half-hour variable: %s", self._hh_var)
        return self._hh_var

    def morning(self, d: date) -> tuple[np.ndarray | None, int]:
        """00:00–10:30 UTC on d (05:30–16:00 Sri Lanka time): sum of the half-hour files found, and how many."""
        tot, n = self.halfhours(d, range(N_HH))
        return tot, n

    def halfhours(self, d: date, ks) -> tuple[np.ndarray | None, int]:
        """Sum (mm) of the half-hour Early files k (0 = 00:00–00:30 UTC) of UTC day d that were found, and how many."""
        doy = d.timetuple().tm_yday
        folder = f"{BASE}/{HH_COLL}/{d.year}/{doy:03d}"
        names = self._listing(f"{folder}/contents.html", r'(3B-HHR-E\.MS\.MRG[^"/<>]*?\.HDF5)')
        urls = []
        for k in ks:
            start = f"S{(k * 30) // 60:02d}{(k * 30) % 60:02d}00"
            match = [n for n in names if f".{d:%Y%m%d}-{start}-" in n]
            if match:
                urls.append((start, f"{folder}/{match[-1]}"))
        if not urls:
            return None, 0
        var = self._var(urls[0][1])

        def one(item):
            start, url = item
            r = self._get(f"{url}.ascii?{var}[0:0][{LON0}:{LON1}][{LAT0}:{LAT1}]")
            a = parse_ascii(r.text) if r.ok else None
            if a is None:
                log.warning("IMERG HH %s %s: unreadable: %r", d, start, r.text[:200])
            return a

        # a few requests at a time (NASA's server answers each in ~4 s); still a light load
        with ThreadPoolExecutor(max_workers=WORKERS) as ex:
            parts = [a for a in ex.map(one, urls) if a is not None]
        total = sum(np.nan_to_num(a, nan=0.0) * 0.5 for a in parts)   # mm/h over half an hour
        # the sum of the files found is kept with their count: the v2 rules allow up to 2 missing files and scale up
        return (total if parts else None), len(parts)


# ---------- storage ----------
def _path(y: int, m: int):
    return DIR / f"{y:04d}-{m:02d}.npz"


def load_month(y: int, m: int) -> dict:
    p = _path(y, m)
    if not p.exists():
        return {}
    z = np.load(p)
    return {date.fromisoformat(str(s)): (z["daily"][i], z["morning"][i], int(z["n_hh"][i]))
            for i, s in enumerate(z["dates"])}


def save_month(y: int, m: int, rows: dict) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    ds = sorted(rows)
    np.savez_compressed(_path(y, m), dates=np.array([d.isoformat() for d in ds]),
                        daily=np.stack([rows[d][0] for d in ds]), morning=np.stack([rows[d][1] for d in ds]),
                        n_hh=np.array([rows[d][2] for d in ds], dtype=np.int16))


def fetch(hours: float = 4.5, max_failures: int = 20, newest_first: bool = False) -> dict:
    s = _session()
    if s is None:
        log.info("IMERG grid: no EARTHDATA_TOKEN; skipping")
        return {"skipped": "no token"}
    f, t0, fails, added = Fetcher(s), time.monotonic(), 0, 0
    last = date.today() - timedelta(days=1)
    days = [START + timedelta(days=i) for i in range((last - START).days + 1)]
    if newest_first:
        days = days[::-1]
    cache: dict = {}
    dirty: set = set()

    def flush():
        for ym in dirty:
            save_month(*ym, cache[ym])
        dirty.clear()

    last_flush = time.monotonic()
    for d in days:
        if time.monotonic() - t0 > hours * 3600:
            log.warning("IMERG grid: time limit reached; the rest waits for the next run")
            break
        ym = (d.year, d.month)
        if ym not in cache:
            cache[ym] = load_month(*ym)
        have = cache[ym].get(d)
        # complete days are done; an incomplete day is retried only while it is recent (NASA may still add files),
        # older ones were already tried during the backfill and the archive does not change
        if have is not None and (have[2] == N_HH or d < last - timedelta(days=30)):
            continue
        try:
            dl = from_u16(have[0]) if have is not None else f.daily(d)
            if dl is None:
                continue                  # not published yet
            mo, n = f.morning(d)
            fails = 0
        except PermissionError:
            flush()                       # keep what this run already fetched
            raise
        except (requests.RequestException, RuntimeError) as e:
            log.warning("IMERG grid %s: %s", d, e)
            fails += 1
            if fails >= max_failures:
                log.warning("IMERG grid: %d errors in a row; NASA's server looks down", fails)
                break
            continue
        cache[ym][d] = (to_u16(dl), to_u16(mo) if mo is not None else np.full((NLON, NLAT), MISSING, np.uint16), n)
        dirty.add(ym)
        added += 1
        if time.monotonic() - last_flush > 600:
            flush()
            last_flush = time.monotonic()
    flush()
    stats = {"days_written": added, "requests": f.n, "minutes": round((time.monotonic() - t0) / 60, 1)}
    log.info("IMERG grid: %s", stats)
    return stats


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--hours", type=float, default=4.5)
    ap.add_argument("--newest-first", action="store_true")
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    print(fetch(a.hours, newest_first=a.newest_first))
