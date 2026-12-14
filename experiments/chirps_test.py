"""CHIRPS as a third independent referee. Rules (fixed first): experiments/chirps_RULES.md.

    python experiments/chirps_test.py fetch   # CHIRPS v2.0 daily at the 25 district points -> data/raw/chirps/daily.parquet
    python experiments/chirps_test.py test    # score -> reports/experiments/chirps.json

The test rebuilds the backtest exactly as training does (same split, the saved evaluation models trained on the
training years only, same baselines and professional forecasts) and runs the very same scoring code used for NASA
IMERG, with CHIRPS swapped in as the truth. IMERG is scored again alongside as a check that the rebuild matches the
published report.
"""
from __future__ import annotations

import io
import json
import logging
import sys
import time
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
import requests

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from lankaweather import imerg, train  # noqa: E402
from lankaweather.config import MODELS, load_config, towns  # noqa: E402
from lankaweather.features import build, feature_columns  # noqa: E402
from lankaweather.fetch import load_history  # noqa: E402

log = logging.getLogger("chirps")
DIR = ROOT / "data/raw/chirps"
OUT = ROOT / "reports/experiments/chirps.json"
CHC_ROOT = "https://data.chc.ucsb.edu/products/CHIRPS/v2.0/global_daily/netcdf"
START = "2022-01-01"


def fetch() -> dict:
    """CHIRPS v2.0 daily, the Climate Hazards Center's own 0.25° yearly files; the 0.25° cell holding each district
    point (a ~25 km box, the scale the model works at). Each file is cut to Sri Lanka and deleted after use."""
    import xarray as xr
    DIR.mkdir(parents=True, exist_ok=True)
    s = requests.Session()
    s.headers["User-Agent"] = "lanka-weather/0.1 (+https://github.com/X-355/lanka-weather)"
    pts = [(t.key, t.lat, t.lon) for t in towns()]
    frames, tmp = [], Path("/tmp/chirps.nc")
    import re
    names = {}
    for sub in ("p25", "p05"):          # prefer the 0.25° files; the listing gives the exact names
        ix = s.get(f"{CHC_ROOT}/{sub}/", timeout=120)
        log.info("listing %s: HTTP %s", sub, ix.status_code)
        if ix.ok:
            for n in sorted(set(re.findall(r'href="([^"]+\.nc)"', ix.text))):
                m = re.search(r"(20\d\d)", n)
                if m and int(m.group(1)) >= int(START[:4]):
                    names.setdefault(int(m.group(1)), f"{CHC_ROOT}/{sub}/{n}")
            if names:
                break
    log.info("files: %s", names)
    if not names:
        raise RuntimeError("no CHIRPS daily NetCDF files found in the listing")
    for year, url in sorted(names.items()):
        for attempt in range(4):
            r = s.get(url, stream=True, timeout=900)
            if r.ok:
                with tmp.open("wb") as f:
                    for chunk in r.iter_content(1 << 22):
                        f.write(chunk)
                break
            log.warning("%s: HTTP %s, retrying", year, r.status_code)
            time.sleep(30 * (attempt + 1))
        if not r.ok:
            r.raise_for_status()
        ds = xr.open_dataset(tmp)
        lat = "latitude" if "latitude" in ds.coords else "lat"
        lon = "longitude" if "longitude" in ds.coords else "lon"
        for key, la, lo in pts:
            v = ds["precip"].sel({lat: la, lon: lo}, method="nearest")
            frames.append(pd.DataFrame({"date": pd.to_datetime(v["time"].values).normalize(), "chirps_mm": v.values.astype(float),
                                        "town": key, "cell_lat": float(v[lat]), "cell_lon": float(v[lon])}))
        log.info("%d: %d days", year, ds.sizes["time"])
        ds.close()
        tmp.unlink()
    out = pd.concat(frames, ignore_index=True)
    out = out[out["chirps_mm"] >= 0]   # missing values are negative in CHIRPS
    out.to_parquet(DIR / "daily.parquet", index=False)
    return {"rows": int(len(out)), "from": str(out["date"].min().date()), "to": str(out["date"].max().date())}


def truth() -> pd.DataFrame:
    d = pd.read_parquet(DIR / "daily.parquet").dropna(subset=["chirps_mm"])
    d = d.rename(columns={"date": "target_date", "chirps_mm": "obs_mm"})
    d["product"] = "chirps-v2-final"
    return d[["town", "target_date", "obs_mm", "product"]]


def rebuild_test(cfg: dict) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The backtest frame exactly as training builds it, predicted by the saved evaluation models."""
    rain_mm = cfg["target"]["rain_mm"]
    hist = load_history()
    feat = build(hist)
    cols = feature_columns(feat)
    lab = feat.dropna(subset=["y_rain"]).copy()
    t_end, v_end = pd.Timestamp(cfg["split"]["train_end"]), pd.Timestamp(cfg["split"]["valid_end"])
    tr = lab[lab["target_date"] <= t_end]
    test = lab[lab["target_date"] > v_end].copy()
    meta = json.loads((MODELS / "metadata.json").read_text())
    for target, fname in (("p_rain", "rain"), ("p_heavy", "heavy")):
        test[target] = lgb.Booster(model_file=str(MODELS / "eval" / f"{fname}.txt")).predict(test[meta.get("features", cols)])
    test = train.add_baselines(test, train.climatology_table(tr, "y_rain"), train.climatology_table(tr, "y_heavy"),
                               train.markov_table(tr, rain_mm), rain_mm)
    nwp = train.load_nwp()
    if nwp is not None:
        test = test.merge(nwp, on=["town", "target_date"], how="left")
    return test, hist


def verdict(rank: dict, a: str, b: str) -> str:
    """Rules: 95% interval of the AUC difference entirely above 0 / includes 0 / entirely below 0."""
    d = (rank or {}).get("diff", {}).get(f"{a} - {b}")
    if not d:
        return "not computed"
    return "confirms" if d["lo"] > 0 else "contradicts" if d["hi"] < 0 else "no clear difference"


def test() -> dict:
    cfg = load_config()
    test_df, hist = rebuild_test(cfg)
    real_imerg = imerg.truth
    check = train.evaluate_extended(test_df, hist, cfg).get("imerg")   # the published IMERG numbers, rebuilt
    imerg.truth = truth                                                 # same scoring code, CHIRPS as the truth
    try:
        res = train.evaluate_extended(test_df, hist, cfg).get("imerg")
    finally:
        imerg.truth = real_imerg
    out = {"rules": "experiments/chirps_RULES.md", "data": "CHIRPS v2.0 daily (Climate Hazards Center 0.25° files), the 0.25° cell holding each district point",
           "chirps": res, "imerg_rebuilt_check": {k: (v or {}).get("ranking") for k, v in (check or {}).items() if isinstance(v, dict)}}
    strict = (res or {}).get("strict")
    if not strict or strict.get("n", 0) < 400 or strict.get("n_days", 0) < 60:
        out["verdicts"] = "not enough data"
    else:
        out["verdicts"] = {f"{a} vs {b}": verdict(strict["ranking"], a, b)
                           for a, b in (("hybrid", "ecmwf_cal"), ("hybrid", "model"), ("model", "ecmwf_cal"))}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1, default=float))
    return out


def site() -> dict:
    """Write site/data/chirps.json: the CHIRPS tables for the Forecast tab, with CHIRPS labels."""
    r = json.loads(OUT.read_text())
    c = r.get("chirps") or {}
    names = {"strict": "CHIRPS: strict test, later days only", "nwp_era": "CHIRPS: with the hybrid and ECMWF, out-of-fold",
             "all_years": "CHIRPS: Weather Lab vs Markov, all days with CHIRPS data"}
    out = {k: dict(v, label=names[k]) for k, v in c.items() if k in names and isinstance(v, dict)}
    out["verdicts"] = r.get("verdicts")
    dst = ROOT / "site/data/chirps.json"
    dst.write_text(json.dumps(out, default=float))
    return {"wrote": str(dst), "blocks": list(out)}


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "fetch":
        print(json.dumps(fetch(), indent=1))
    elif cmd == "test":
        r = test()
        print(json.dumps({k: r[k] for k in ("verdicts",)}, indent=1))
    elif cmd == "site":
        print(json.dumps(site(), indent=1))
    else:
        sys.exit(__doc__)
