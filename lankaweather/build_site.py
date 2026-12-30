"""Turn models, reports, the ledger and the data cache into small JSON files for the static site."""
from __future__ import annotations

import json
import logging
import shutil
from datetime import datetime, timezone

import numpy as np
import pandas as pd

from .config import ERA5_DIR, LIVE_DIR, MODELS, REPORTS, SITE_DATA, load_config, towns
from .features import SEASON_NAMES, SEASON_OF_MONTH
from .fetch import load_history, load_places, load_power
from .predict import ledger_summary, read_ledger

log = logging.getLogger(__name__)


def _r(a, d=1):
    return [None if (x is None or (isinstance(x, float) and np.isnan(x))) else round(float(x), d) for x in a]


def _write(name: str, obj) -> None:
    SITE_DATA.mkdir(parents=True, exist_ok=True)
    def conv(o):
        if isinstance(o, np.integer):
            return int(o)
        if isinstance(o, np.floating):
            return None if np.isnan(o) else float(o)
        raise TypeError(type(o))

    (SITE_DATA / name).write_text(json.dumps(obj, separators=(",", ":"), allow_nan=False, default=conv))


def build_meta() -> None:
    cfg = load_config()
    meta = json.loads((MODELS / "metadata.json").read_text()) if (MODELS / "metadata.json").exists() else {}
    _write("meta.json", {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "synthetic": (ERA5_DIR / "SYNTHETIC").exists(),
        "towns": [t.__dict__ for t in towns()],
        "targets": cfg["target"],
        "model": {k: meta.get(k) for k in ["version", "trained_at", "data_source", "data_range", "split", "rows"]},
        "nwp_models": cfg["nwp"]["models"],
        "solar": cfg["solar"],
        "seasons": SEASON_NAMES,
    })


def build_metrics() -> None:
    p = REPORTS / "metrics.json"
    if p.exists():
        full = json.loads(p.read_text())
        m = dict(full["metrics"])
        places = m.pop("places", None)
        _write("metrics.json", {"metrics": m, "importance": full["importance"],
                                "places_summary": {k: v for k, v in (places or {}).items() if k != "by_place"} or None})
        _write("places_backtest.json", (places or {}).get("by_place", {}))


def build_backtest() -> None:
    p = REPORTS / "test_predictions.parquet"
    if not p.exists():
        return
    t = pd.read_parquet(p)
    # Hybrid and calibrated ECMWF for the day checker: out-of-fold, so each day is predicted by a fit that
    # never saw it (see hybrid.evaluate). Only from 2024, when the professional-forecast archive starts.
    try:
        from .hybrid import evaluate as hy_eval
        _, d = hy_eval(t)
        if d is not None:
            t = t.merge(d[["town", "target_date", "p_hybrid_oof", "p_ecmwf_cal_oof"]], on=["town", "target_date"], how="left")
    except Exception as e:
        log.warning("hybrid for day checker failed: %s", e)
    nwp_cols = [c for c in t if c.startswith("nwp_")]
    out = {}
    for town, g in t.groupby("town"):
        g = g.sort_values("target_date")
        out[town] = {
            "start": g["target_date"].min().date().isoformat(),
            "dates": g["target_date"].dt.strftime("%Y-%m-%d").tolist(),
            "obs": _r(g["y_amount"]),
            "p": _r(g["p_rain"], 3),
            "ph": _r(g["p_heavy"], 3),
            "clim": _r(g["p_clim"], 3),
            "markov": _r(g["p_markov"], 3),
            **{c: _r(g[c]) for c in nwp_cols},
            **({"hybrid": _r(g["p_hybrid_oof"], 3), "ecmwf_cal": _r(g["p_ecmwf_cal_oof"], 3)} if "p_hybrid_oof" in g else {}),
        }
    _write("backtest.json", out)


def build_ledger() -> None:
    led = read_ledger()
    rows = led.tail(31 * len(towns())).replace({np.nan: None}).to_dict(orient="records")
    _write("ledger.json", {"summary": ledger_summary(), "recent": rows})


def build_climate(hist: pd.DataFrame) -> None:
    """Monsoon/rainfall dashboard: normals, this year vs normal, season totals by year, last 90 days."""
    cfg = load_config()
    rain_mm = cfg["target"]["rain_mm"]
    h = hist.copy()
    h["year"], h["month"] = h["date"].dt.year, h["date"].dt.month
    last_day = h["date"].max()
    full_years = [y for y in sorted(h["year"].unique()) if (h[h["year"] == y]["date"].dt.day_of_year.max() >= 365)]
    # WMO standard climate normal 1991-2020 (falls back to whatever full years exist)
    base_years = [y for y in full_years if 1991 <= y <= 2020] or full_years
    live_path = LIVE_DIR / "latest.parquet"
    live = pd.read_parquet(live_path) if live_path.exists() else None
    out = {"last_day": last_day.date().isoformat(), "baseline": [min(base_years), max(base_years)], "towns": {},
           "provisional_through": None if live is None else live["date"].max().date().isoformat()}
    for town, g in h.groupby("town"):
        prov = []
        if live is not None:
            lv = live[(live["town"] == town) & (live["date"] > g["date"].max())].sort_values("date")
            prov = [{"date": d.date().isoformat(), "precip": None if pd.isna(p) else round(float(p), 1)}
                    for d, p in zip(lv["date"], lv["precip"])]
        out["towns"][town] = _climate_one(g, base_years, last_day, rain_mm, prov)
    _write("climate.json", out)


def _climate_one(g: pd.DataFrame, base_years: list, last_day: pd.Timestamp, rain_mm: float, prov: list) -> dict:
    """Monthly normals, recent years, monsoon seasons and the last 90 days for one place."""
    g = g.assign(year=g["date"].dt.year, month=g["date"].dt.month)
    monthly = g.groupby(["year", "month"]).agg(total=("precip", "sum"), wet=("precip", lambda x: int((x >= rain_mm).sum())),
                                               days=("precip", "size")).reset_index()
    base = monthly[monthly["year"].isin(base_years)]
    normal = base.groupby("month")[["total", "wet"]].mean()
    p10 = base.groupby("month")["total"].quantile(0.1)
    p90 = base.groupby("month")["total"].quantile(0.9)
    by_year = {}
    for y in sorted(monthly["year"].unique())[-6:]:
        m = monthly[monthly["year"] == y].set_index("month")
        by_year[int(y)] = [None if mo not in m.index else round(float(m.at[mo, "total"]), 1) for mo in range(1, 13)]
    # Seasonal totals by "monsoon year" (NEM Dec counts toward the following year's NEM).
    s_ = g.assign(season=g["month"].map(SEASON_OF_MONTH), syear=np.where(g["month"] == 12, g["year"] + 1, g["year"]))
    st = s_.groupby(["syear", "season"])["precip"].agg(["sum", "size"]).reset_index()
    expected = {"NEM": 90, "FIM": 61, "SWM": 153, "SIM": 61}
    seasons = {}
    for code in ["NEM", "FIM", "SWM", "SIM"]:
        q = st[st["season"] == code]
        complete = q[q["size"] >= expected[code] - 1]
        seasons[code] = {"years": complete["syear"].astype(int).tolist(), "totals": _r(complete["sum"]), "partial": None}
        inprog = q[(q["size"] < expected[code] - 1) & (q["syear"] == q["syear"].max())]
        if len(inprog) and inprog["syear"].iloc[0] >= last_day.year:
            seasons[code]["partial"] = {"year": int(inprog["syear"].iloc[0]), "total": round(float(inprog["sum"].iloc[0]), 1),
                                        "days": int(inprog["size"].iloc[0]), "of": expected[code]}
    recent = g[g["date"] > last_day - pd.Timedelta(days=90)]
    return {"normal_total": _r(normal["total"]), "normal_wet": _r(normal["wet"]), "p10": _r(p10), "p90": _r(p90),
            "by_year": by_year, "annual_normal": round(float(normal["total"].sum()), 0), "seasons": seasons,
            "recent": {"dates": recent["date"].dt.strftime("%Y-%m-%d").tolist(), "precip": _r(recent["precip"])},
            # Days newer than ERA5, from the operational analysis used for tonight's forecast. Replaced once ERA5 has them.
            "provisional": prov}


def _heavy_one(g: pd.DataFrame, thr: float) -> dict:
    g = g.assign(month=g["date"].dt.month)
    n_years = max(1.0, len(g) / 365.25)  # places can have different record lengths
    heavy = g[g["precip"] >= thr]
    per_month = heavy.groupby("month").size().reindex(range(1, 13), fill_value=0) / n_years
    events = heavy.sort_values("date", ascending=False).head(15)
    return {"per_month": _r(per_month, 2), "per_year": round(len(heavy) / n_years, 2),
            "max": {"mm": round(float(g["precip"].max()), 1), "date": g.loc[g["precip"].idxmax(), "date"].date().isoformat()},
            "recent_events": [{"date": d.date().isoformat(), "mm": round(float(p), 1)} for d, p in zip(events["date"], events["precip"])],
            "years": [int(g["date"].dt.year.min()), int(g["date"].dt.year.max())]}


def build_town_bundles() -> None:
    """One file per district with its towns: rainfall dashboard, heavy-rain record and day-by-day backtest.

    Town weather comes from each town's own ERA5 cell, which starts in places.history_start (2014), so a town's
    "normal" is the average of its full years since then, not the 1991–2020 normal the districts use. The pages
    say so. Loaded only when someone picks a town.
    """
    from .fetch import load_place_history, load_places
    ph, places = load_place_history(), load_places()
    if ph is None or places is None:
        return
    cfg = load_config()
    rain_mm, thr = cfg["target"]["rain_mm"], cfg["target"]["heavy_mm"]
    ph = ph[["town", "date", "precip"]].dropna(subset=["precip"])
    last_day = ph["date"].max()
    years = ph["date"].dt.year
    full = sorted(y for y in years.unique() if (ph[years == y]["date"].dt.day_of_year.max() >= 365))
    pred_p = REPORTS / "places_test_predictions.parquet"
    pred = pd.read_parquet(pred_p) if pred_p.exists() else None
    out_dir = SITE_DATA / "towns"
    out_dir.mkdir(parents=True, exist_ok=True)
    for district, names in places.groupby("district")["name"]:
        bundle = {"district": district, "baseline": [int(min(full)), int(max(full))] if full else None,
                  "last_day": last_day.date().isoformat(), "towns": {}}
        for name in names:
            g = ph[ph["town"] == name].sort_values("date")
            if len(g) < 365:
                continue
            entry = {"climate": _climate_one(g, full, last_day, rain_mm, []), "heavy": _heavy_one(g, thr)}
            if pred is not None:
                q = pred[pred["town"] == name].sort_values("target_date")
                if len(q):
                    entry["backtest"] = {"dates": q["target_date"].dt.strftime("%Y-%m-%d").tolist(), "obs": _r(q["y_amount"]),
                                         "p": _r(q["p_rain"], 3), "ph": _r(q["p_heavy"], 3), "clim": _r(q["p_clim"], 3),
                                         "markov": _r(q["p_markov"], 3)}
            bundle["towns"][name] = entry
        (out_dir / f"{district}.json").write_text(json.dumps(bundle, separators=(",", ":"), default=str))
    log.info("town bundles written for %d districts", places["district"].nunique())


def build_solar(hist: pd.DataFrame) -> None:
    """Monthly mean daily irradiation (kWh/m²/day) per town; NASA POWER first, ERA5 as fallback."""
    out = {}
    for t in towns():
        pw = load_power(t.key)
        if pw is not None and pw["ghi"].notna().sum() > 365:
            src, d = "NASA POWER (CERES/MERRA-2)", pw[["date", "ghi", "ghi_clear"]].dropna(subset=["ghi"])
        else:
            g = hist[hist["town"] == t.key]
            src, d = "Open-Meteo ERA5", pd.DataFrame({"date": g["date"], "ghi": g["sw_rad"] / 3.6, "ghi_clear": np.nan})
        d = d.assign(year=d["date"].dt.year, month=d["date"].dt.month)
        monthly = d.groupby("month")["ghi"].mean()
        annual = d.groupby("year")["ghi"].agg(["mean", "size"])
        annual = annual[annual["size"] >= 360]["mean"]
        out[t.key] = {
            "source": src, "ghi_month": _r(monthly, 2),
            "clear_month": _r(d.groupby("month")["ghi_clear"].mean(), 2),
            "annual_mean": round(float(monthly.mean()), 2),
            "annual_p10": round(float(annual.quantile(0.1)), 2) if len(annual) else None,
            "annual_p90": round(float(annual.quantile(0.9)), 2) if len(annual) else None,
            "years": [int(d["year"].min()), int(d["year"].max())],
        }
    _write("solar.json", out)


def build_heavy(hist: pd.DataFrame) -> None:
    cfg = load_config()
    thr = cfg["target"]["heavy_mm"]
    h = hist.assign(month=hist["date"].dt.month, year=hist["date"].dt.year)
    out = {"threshold_mm": thr, "towns": {}}
    for town, g in h.groupby("town"):
        out["towns"][town] = _heavy_one(g, thr)
    _write("heavy.json", out)


def run() -> None:
    SITE_DATA.mkdir(parents=True, exist_ok=True)
    build_meta()
    build_places()
    build_metrics()
    build_backtest()
    build_ledger()
    hist = load_history()
    build_climate(hist)
    build_solar(hist)
    build_heavy(hist)
    build_town_bundles()
    build_cyclones()
    if (REPORTS / "REPORT.md").exists():
        shutil.copy(REPORTS / "REPORT.md", SITE_DATA / "REPORT.md")
    log.info("site data written to %s", SITE_DATA)


def build_cyclones() -> None:
    from .cyclones import build
    build()


# Sinhala and Tamil for forecast towns that no list has under this spelling (from the Ministry of Home Affairs' names)
PLACE_NAMES = {"Chenkalady": ("චෙන්කලඩි", "செங்கலடி"), "Dehiwala-Mount Lavinia": ("දෙහිවල-ගල්කිස්ස", "தெஹிவளை-கல்கிசை"),
               "Kotikawatta": ("කොටිකාවත්ත", "கொட்டிகாவத்தை"), "Pita Kotte": ("පිටකෝට්ටේ", "பிட்டகோட்டே"), "Dickwella": ("දික්වැල්ල", "திக்வெல்ல"),
               "Sri Jayawardenepura Kotte": ("ශ්‍රී ජයවර්ධනපුර කෝට්ටේ", "ஸ்ரீ ஜயவர்தனபுர கோட்டை"), "Valvedditturai": ("වල්වෙට්ටිතුරෙයි", "வல்வெட்டித்துறை")}


def one_of_each(items: list[list], km: float = 1.0) -> list[list]:
    """The lists sometimes hold one place twice (same name and district, less than 1 km apart): keep the first and lend it
    any Sinhala or Tamil name that only the other one has."""
    import math
    out, seen = [], {}
    for i in items:
        same = seen.setdefault((i[0].lower(), i[3]), [])
        twin = next((o for o in same if math.hypot((o[5] - i[5]) * 111, (o[6] - i[6]) * 111 * math.cos(math.radians(i[5]))) < km), None)
        if twin:
            twin[1], twin[2] = twin[1] or i[1], twin[2] or i[2]
        else:
            same.append(i)
            out.append(i)
    return out


def known_towns(items: list[list], pl) -> list[int]:
    """Row numbers of the towns people mean first when a small village has the same name (Ambalangoda in Galle, not the
    village near Polgasowita): our forecast towns, and what OpenStreetMap calls a town or a city."""
    import math
    from .config import ROOT
    key = lambda n: n.lower().replace("-", " ")
    want = [] if pl is None else [(r.name, r.district, float(r.lat), float(r.lon)) for r in pl.itertuples()]
    osm = ROOT / "config" / "osm_places.csv"
    if osm.exists():
        o = pd.read_csv(osm, dtype=str, keep_default_na=False)
        want += [(r.name, r.district, float(r.lat), float(r.lon)) for r in o.itertuples() if r.place in ("town", "city")]
    rows = {}
    for n, i in enumerate(items):
        rows.setdefault(key(i[0]), []).append(n)
    out = set()
    for name, _, lat, lon in want:
        far = lambda n: math.hypot((items[n][5] - lat) * 111, (items[n][6] - lon) * 110)
        best = min(rows.get(key(name), []), key=far, default=None)
        if best is not None and far(best) <= 5:
            out.add(best)
    return sorted(out)


def build_places() -> None:
    """Town lists for the site: forecast towns (places.json) and the full place finder (gazetteer.json)."""
    from .config import ROOT
    pl = load_places()
    if pl is not None:
        _write("places.json", [{"name": r.name, "district": r.district, "lat": float(r.lat), "lon": float(r.lon)}
                               for r in pl.itertuples()])
    gpath = ROOT / "config" / "gazetteer.csv"
    if gpath.exists():
        g = pd.read_csv(gpath, dtype=str, keep_default_na=False)
        items = [[r.name, r.name_si, r.name_ta, r.district, r.postcode, round(float(r.lat), 4), round(float(r.lon), 4)]
                 for r in g.itertuples()]
        osm = ROOT / "config" / "osm_places.csv"
        if osm.exists():  # OpenStreetMap villages; "o" flags them so the site can credit OSM
            o = pd.read_csv(osm, dtype=str, keep_default_na=False)
            items += [[r.name, r.name_si, r.name_ta, r.district, "", round(float(r.lat), 4), round(float(r.lon), 4), "o"]
                      for r in o.itertuples()]
        gn = ROOT / "config" / "gn_divisions.csv"
        if gn.exists():  # official Grama Niladhari divisions; skip ones that duplicate a named town within 3 km
            import math, re
            key = lambda n: re.sub(r"[^a-z0-9]", "", n.lower())
            km = lambda a, b: math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 111 * math.cos(math.radians(a[0])))
            g = pd.read_csv(gn, dtype=str, keep_default_na=False)
            from .gazetteer import official_district, official_names, tidy
            g = official_names(g)
            items = official_district(tidy(items), g)
            # a town moved to its right place may now sit on its own OpenStreetMap point: keep the town
            post = {}
            for i in items:
                if len(i) == 7:
                    post.setdefault(key(i[0]), []).append((i[5], i[6]))
            items = [i for i in items if len(i) == 7 or not any(km((i[5], i[6]), q) <= 3 for q in post.get(key(i[0]), []))]
            named, near = {}, {}
            for i in items:
                named.setdefault(key(i[0]), []).append(i)
                near.setdefault(key(i[0]), []).append((i[5], i[6]))
            for r in tidy([[r.name, r.name_si, r.name_ta, r.district, "", round(float(r.lat), 4), round(float(r.lon), 4), "g"]
                           for r in g.itertuples()]):
                if any(km((r[5], r[6]), q) <= 3 for q in near.get(key(r[0]), [])):
                    for i in named.get(key(r[0]), []):    # the same place from another list: lend it the names it lacks
                        if (not i[1] or not i[2]) and km((r[5], r[6]), (i[5], i[6])) <= 3:
                            i[1], i[2] = i[1] or r[1], i[2] or r[2]
                    continue
                items.append(r)
        have = {(i[0].lower().replace("-", " "), i[3]) for i in items}
        if pl is not None:  # forecast towns that the gazetteer lacks
            items += [[r.name, *PLACE_NAMES.get(r.name, ("", "")), r.district, "", round(float(r.lat), 4), round(float(r.lon), 4)]
                      for r in pl.itertuples() if (r.name.lower().replace("-", " "), r.district) not in have
                      and not any(i[0].lower() == r.name.lower() and abs(i[5] - r.lat) < 0.05 and abs(i[6] - r.lon) < 0.05 for i in items)]
        items = one_of_each(items)
        _write("gazetteer.json", {"fields": ["name", "si", "ta", "district", "postcode", "lat", "lon", "src"],
                                  "towns": known_towns(items, pl), "rows": items})
