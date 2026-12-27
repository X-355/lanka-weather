"""Daily operational forecast and the live ledger.

The ledger is append-only: the first forecast issued for a (town, date) is locked in and is
later scored against ERA5 once that day is published (~6 days later). That gives a genuine,
out-of-sample track record that cannot be tuned after the fact.
"""
from __future__ import annotations

import json
import os
import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import lightgbm as lgb
import numpy as np
import pandas as pd

from .config import ERA5_DIR, LEDGER, MODELS, REPORTS, SITE_DATA, load_config, towns
from .features import SEASON_NAMES, SEASON_OF_MONTH, build, build_points
from .fetch import fetch_live, fetch_live_places, load_history, load_places
from .http import Client
from .metrics import scores
from . import amounts, hybrid, landslide, livenwp

log = logging.getLogger(__name__)

LEDGER_COLS = ["issued_at", "issue_date", "target_date", "town", "p_rain", "p_heavy", "p_clim", "p_markov",
               "model_version", "input_source", "obs_precip", "obs_rain", "obs_heavy", "scored_at",
               # added Nov 2026: the hybrid is what's published as p_rain when the professional forecasts were
               # available; p_base is the Weather Lab model alone. ECMWF ensemble = ECMWF's own probability.
               "method", "p_base", "p_base_heavy", "nwp_ecmwf_ifs025", "nwp_gfs_seamless", "nwp_icon_seamless",
               "p_ecmwf_ens", "p_ecmwf_ens_heavy", "obs_imerg", "imerg_product",
               # added 29 Nov 2026: every issue is kept and scored separately; the headline uses the evening slot
               "issue_slot", "lead_hours",
               # added 29 Nov 2026: which model run fed the hybrid (start time, UTC) and its lead to midday
               "run_ecmwf", "run_gfs", "run_icon", "run_lead_ecmwf_h"] + \
              [c for c in hybrid.EXTRA] + \
              ["p_10", "p_25", "p_base_10", "p_base_25"] + \
              ["run_aifs", "run_gem"]   # added 25 Dec 2026: run start times (UTC) of the other two models in the hybrid
TEXT_COLS = ["issued_at", "issue_date", "target_date", "town", "model_version", "input_source", "scored_at", "method",
             "imerg_product", "issue_slot", "run_ecmwf", "run_gfs", "run_icon", "run_aifs", "run_gem"]


def issue_slot(issued_at: str, target_date: str) -> tuple[str, float]:
    """("evening" | "off-schedule", hours from issue to the start of the target day, Sri Lanka time).

    Evening = issued 18:00–22:00 on the day before the target day. Anything else (a manual run, a job GitHub
    started hours late) is kept and scored, but reported separately and left out of the headline scores.
    """
    tz = load_config()["timezone"]
    t = pd.Timestamp(issued_at)
    t = (t.tz_localize("UTC") if t.tzinfo is None else t).tz_convert(tz)
    start = pd.Timestamp(target_date).tz_localize(tz)
    lead = round((start - t).total_seconds() / 3600, 1)
    evening = (start - pd.Timedelta(days=1)).date() == t.date() and EARLIEST_HOUR <= t.hour < LATEST_HOUR
    return ("evening" if evening else "off-schedule"), lead


def add_hybrid(df: pd.DataFrame, nwp: pd.DataFrame | None) -> pd.DataFrame:
    """Keep the model's own probabilities as p_base*, and publish the hybrid where all inputs are present."""
    df = df.copy()
    df["p_base"], df["p_base_heavy"], df["method"] = df["p_rain"], df["p_heavy"], "model"
    spec = hybrid.load_spec()
    if nwp is None or spec is None or not len(nwp):
        return df
    df = df.merge(nwp, on="key", how="left")
    args = [df.get(c) for c in hybrid.NWP]
    hr = hybrid.apply(spec["rain"], df["p_base"], *args)
    hh = hybrid.apply(spec["heavy"], df["p_base_heavy"], *args)
    ok = ~np.isnan(hr)
    df.loc[ok, "p_rain"], df.loc[ok, "p_heavy"], df.loc[ok, "method"] = hr[ok], hh[ok], "hybrid"
    # A newer model (AIFS, GEM) missing for a district: use the earlier 3-model hybrid there, not Weather Lab alone.
    if "rain3" in spec and (~ok).any():
        r3 = hybrid.apply(spec["rain3"], df["p_base"], *args)
        h3 = hybrid.apply(spec["heavy3"], df["p_base_heavy"], *args)
        k = ~ok & ~np.isnan(r3)
        df.loc[k, "p_rain"], df.loc[k, "p_heavy"], df.loc[k, "method"] = r3[k], h3[k], "hybrid3"
    return df


def nwp_missing(df: pd.DataFrame) -> dict:
    """Which professional models didn't arrive, and for which districts (for the site and the run log)."""
    out = {}
    for c in hybrid.NWP:
        miss = df["town"][df[c].isna()].tolist() if c in df else df["town"].tolist()
        if miss:
            out[c[4:]] = miss
    return out


def load_models():
    meta = json.loads((MODELS / "metadata.json").read_text())
    rain = lgb.Booster(model_file=str(MODELS / "rain.txt"))
    heavy = lgb.Booster(model_file=str(MODELS / "heavy.txt"))
    clim = pd.read_csv(MODELS / "climatology_rain.csv")
    clim_h = pd.read_csv(MODELS / "climatology_heavy.csv")
    markov = pd.read_csv(MODELS / "markov.csv")
    return meta, rain, heavy, clim, clim_h, markov


def predict_frame(live: pd.DataFrame, issue_date: pd.Timestamp):
    cfg = load_config()
    meta, rain, heavy, clim, clim_h, markov = load_models()
    # Only the towns this model was trained on, so island-wide features mean the same thing as in training.
    # Newly added towns join at the next retrain.
    live = live[live["town"].isin(meta["towns"])]
    feat = build(live)
    today = feat[feat["date"] == issue_date].copy()
    if len(today) == 0:
        raise RuntimeError(f"no live rows for {issue_date.date()}")
    X = today.reindex(columns=meta["features"])  # columns the API no longer offers become NaN
    today["p_rain"] = rain.predict(X)
    today["p_heavy"] = heavy.predict(X)
    today["doy"] = today["target_date"].dt.day_of_year
    today = today.merge(clim.rename(columns={"p": "p_clim"}), on=["town", "doy"], how="left")
    today = today.merge(clim_h.rename(columns={"p": "p_clim_heavy"}), on=["town", "doy"], how="left")
    today["month"] = today["target_date"].dt.month
    today["today_wet"] = (today["precip"] >= cfg["target"]["rain_mm"]).astype(int)
    today = today.merge(markov.rename(columns={"p": "p_markov"}), on=["town", "month", "today_wet"], how="left")
    return meta, today


EARLIEST_HOUR = 18  # local time: the evening forecast is issued from 18:00, about 6 h before the day starts,
LATEST_HOUR = 22    # while people are still awake. Issues 18:00–22:00 are the "evening" slot (the headline);
                    # a run GitHub starts later (22:00–24:00) is still kept, as "off-schedule". Runs after
                    # midnight are refused; manual runs outside the window need --force.


def run(offline: bool = False, force: bool = False) -> dict:
    cfg = load_config()
    tz = ZoneInfo(cfg["timezone"])
    synthetic = (ERA5_DIR / "SYNTHETIC").exists()
    if offline or synthetic:
        hist = load_history()
        issue_date = hist["date"].max()
        live = hist[hist["date"] > issue_date - pd.Timedelta(days=45)].copy()
        source = "synthetic" if synthetic else "era5-replay"
    else:
        now = datetime.now(tz)
        # A forecast for tomorrow should use an (almost) complete "today". GitHub sometimes starts scheduled
        # jobs hours late; a run that slips past midnight would then be forecasting a day already under way.
        # A run started by hand after the evening window would only add an "off-schedule" set that scores nothing
        # in the headline; data still refreshes, but no forecast is saved unless forced (--force).
        if os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch" and now.hour >= LATEST_HOUR and not force:
            log.warning("manual run at %s, after the %02d:00 window: refreshing data only, no forecast saved "
                        "(re-run before %02d:00, or use the one-off amounts job)", now.strftime("%H:%M"), LATEST_HOUR, LATEST_HOUR)
            return {}
        if not (EARLIEST_HOUR <= now.hour) and not force:
            log.warning("local time %s is outside the issuing window (from %02d:00); not issuing a forecast",
                        now.strftime("%H:%M"), EARLIEST_HOUR)
            return {}
        live = fetch_live(Client(budget=1000))
        issue_date = pd.Timestamp(now.date())
        source = "open-meteo-forecast-api"
    meta, today = predict_frame(live, issue_date)
    cfg_t = cfg["target"]
    target_ts = today["target_date"].iloc[0]
    pts = pd.DataFrame([{"key": t.key, "lat": t.lat, "lon": t.lon} for t in towns() if t.key in set(today["town"])])
    nwp = ens = runs = None
    if not (offline or synthetic):
        try:
            nwp = livenwp.deterministic(Client(budget=500), pts, target_ts)
        except Exception as e:  # the base model still issues a forecast
            log.warning("live professional forecasts failed: %s", e)
        try:
            runs = livenwp.run_info(Client(budget=10), target_ts)
        except Exception as e:
            log.warning("run info failed: %s", e)
        try:
            ens = livenwp.ensemble(Client(budget=1000), pts, target_ts, cfg_t["rain_mm"], cfg_t["heavy_mm"])
        except Exception as e:
            log.warning("ECMWF ensemble failed: %s", e)
    today = add_hybrid(today.assign(key=today["town"]), nwp)
    A = amounts.load()
    today = amounts.add(today, today, A)
    today = landslide.add(today, landslide.load())
    for T in amounts.THRESHOLDS:   # normal chance of ≥ T mm for the date (all years on record), for the map's amount bands
        today[f"p_clim_{T}"] = np.nan
        if A is not None:
            cl = A["clim"][T].rename(columns={"p": "_c"})
            m = today[["town", "target_date"]].assign(doy=today["target_date"].dt.day_of_year).merge(cl, on=["town", "doy"], how="left")
            today[f"p_clim_{T}"] = m["_c"].to_numpy()
    if ens is not None:
        today = today.merge(ens.drop(columns=["n_members"]), on="key", how="left")
    for c in ["p_ecmwf_ens", "p_ecmwf_ens_heavy", *hybrid.NWP]:
        if c not in today:
            today[c] = np.nan

    issued_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    new = pd.DataFrame({
        "issued_at": issued_at,
        "issue_date": issue_date.date().isoformat(),
        "target_date": today["target_date"].dt.date.astype(str),
        "town": today["town"],
        "p_rain": today["p_rain"].round(4),
        "p_heavy": today["p_heavy"].round(4),
        "p_clim": today["p_clim"].round(4),
        "p_markov": today["p_markov"].round(4),
        "model_version": meta["version"],
        "input_source": source,
        "method": today["method"],
        "p_base": today["p_base"].round(4),
        "p_base_heavy": today["p_base_heavy"].round(4),
        **{c: today[c].round(1) for c in hybrid.NWP},
        "p_ecmwf_ens": today["p_ecmwf_ens"],
        "p_ecmwf_ens_heavy": today["p_ecmwf_ens_heavy"],
        **{f"run_{k}": ((runs or {}).get(k) or {}).get("run") for k in ("ecmwf", "gfs", "icon", "aifs", "gem")},
        "run_lead_ecmwf_h": ((runs or {}).get("ecmwf") or {}).get("lead_to_midday_h"),
        **{c: today[c].round(4) for c in ("p_10", "p_25", "p_base_10", "p_base_25")},
    })
    saved = append_ledger(new)
    if "evening" in saved and source != "synthetic":
        _snapshot_features(today, meta, issued_at)
    # The site must show the forecast that is saved and scored. A later run for the same evening adds nothing to
    # the record, so it must not replace what the site shows either; an off-schedule run only shows when no
    # evening forecast exists for that day.
    has_evening = (read_ledger().pipe(lambda L: ((L["target_date"] == new["target_date"].iloc[0]) &
                                                 (L["issue_slot"].fillna("evening") == "evening")).any()))
    if not (offline or synthetic) and ("evening" not in saved) and (not saved or has_evening):
        log.info("forecast for %s already saved; keeping the saved one on the site", new["target_date"].iloc[0])
        return {}

    names = {t.key: t.name for t in towns()}
    target = today["target_date"].iloc[0]
    season = SEASON_OF_MONTH[target.month]
    out = {
        "issued_at": issued_at,
        "issue_date": issue_date.date().isoformat(),
        "target_date": target.date().isoformat(),
        "season": SEASON_NAMES[season],
        "model_version": meta["version"],
        "input_source": source,
        "nwp_runs": runs,
        "archive_lead_h": list(livenwp.ARCHIVE_LEAD_HOURS),
        # which professional models the saved hybrid actually uses (its inputs after the Weather Lab probability)
        "nwp_missing": nwp_missing(today),
        "amounts": amounts_meta(A),
        "landslide": landslide_meta(),
        "hybrid_models": [hybrid.LEGACY.get(n, "nwp_" + n.removeprefix("log1p_"))[4:]
                          for n in (hybrid.load_spec() or {}).get("rain", {}).get("inputs", [])[1:]],
        "towns": [
            {"town": r.town, "name": names[r.town], "p_rain": round(float(r.p_rain), 3),
             "p_heavy": round(float(r.p_heavy), 4), "p_clim": round(float(r.p_clim), 3),
             "p_clim_heavy": round(float(r.p_clim_heavy), 4), "p_markov": round(float(r.p_markov), 3),
             "today_precip": None if pd.isna(r.precip) else round(float(r.precip), 1),
             "method": r.method, "p_base": round(float(r.p_base), 3),
             "ecmwf_mm": None if pd.isna(r.nwp_ecmwf_ifs025) else round(float(r.nwp_ecmwf_ifs025), 1),
             "p_ecmwf_ens": None if pd.isna(r.p_ecmwf_ens) else round(float(r.p_ecmwf_ens), 3),
             **amount_fields(r), **landslide_fields(r),
             **{f"p_clim_{T}": None if pd.isna(getattr(r, f"p_clim_{T}")) else round(float(getattr(r, f"p_clim_{T}")), 4)
                for T in amounts.THRESHOLDS}}
            for r in today.itertuples()
        ],
    }
    try:
        out["places"] = predict_places(live, issue_date, meta, offline=offline or synthetic)
    except Exception as e:  # towns are an extra; never let them block the district forecast
        log.warning("town-level forecasts failed: %s", e)
        out["places"] = []
    SITE_DATA.mkdir(parents=True, exist_ok=True)
    (SITE_DATA / "forecast.json").write_text(json.dumps(out, indent=1))
    log.info("forecast for %s issued (%d towns)", out["target_date"], len(out["towns"]))
    if out["nwp_missing"]:
        log.warning("professional forecasts missing tonight: %s", {k: len(v) for k, v in out["nwp_missing"].items()})
    return out


def _snapshot_features(today: pd.DataFrame, meta: dict, issued_at: str) -> None:
    """Keep the exact inputs of tonight's saved forecast (rain model v2's live record compares on the same inputs,
    experiments/rain_v2/RULES.md). Never allowed to affect the forecast: any error is only logged."""
    try:
        target = str(today["target_date"].iloc[0].date())
        path = LEDGER.parent.parent / "data" / "live_features" / f"{target}.parquet"
        if path.exists():
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        cols = ["town", "date", "target_date"] + [c for c in meta["features"] if c in today.columns]
        today[cols].assign(issued_at=issued_at).to_parquet(path, index=False)
    except Exception as e:  # noqa: BLE001
        log.warning("feature snapshot not saved: %r", e)


def read_ledger() -> pd.DataFrame:
    text = TEXT_COLS
    if LEDGER.exists():
        led = pd.read_csv(LEDGER, dtype={c: "object" for c in text})
    else:
        led = pd.DataFrame(columns=LEDGER_COLS)
    led = led.reindex(columns=LEDGER_COLS)
    for c in LEDGER_COLS:
        if c not in text:
            led[c] = pd.to_numeric(led[c], errors="coerce").astype("float64")
    return led


def append_ledger(new: pd.DataFrame) -> list[str]:
    """Add forecasts; never change or replace a saved one.

    Each issue is kept and scored on its own. Within one slot only the first is kept, so backup runs in the
    same evening (GitHub schedule delays) don't add duplicates; a forecast from a different slot is a new row.
    """
    led = read_ledger()
    new = new.copy()
    sl = [issue_slot(a, d) for a, d in zip(new["issued_at"], new["target_date"])]
    new["issue_slot"], new["lead_hours"] = [x[0] for x in sl], [x[1] for x in sl]
    key = set(zip(led["target_date"], led["town"], led["issue_slot"].fillna("evening")))
    fresh = new[[(d, t, s) not in key for d, t, s in zip(new["target_date"], new["town"], new["issue_slot"])]]
    if len(fresh) < len(new):
        log.info("%d forecasts already saved for this slot; not adding duplicates", len(new) - len(fresh))
    led = pd.concat([led, fresh.reindex(columns=LEDGER_COLS)], ignore_index=True)
    LEDGER.parent.mkdir(parents=True, exist_ok=True)
    led.to_csv(LEDGER, index=False)
    return sorted(set(fresh["issue_slot"]))   # the slots this issue was saved under (empty: nothing new)


def score_ledger() -> dict:
    """Fill observed rainfall for matured ledger rows from the ERA5 cache."""
    cfg = load_config()
    led = read_ledger()
    if not len(led):
        return {"scored": 0}
    try:
        hist = load_history()[["town", "date", "precip"]]
    except FileNotFoundError:
        return {"scored": 0}
    obs = {(t, d.date().isoformat()): p for t, d, p in hist.itertuples(index=False)}
    todo = led["obs_precip"].isna()
    n = 0
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for i in led.index[todo]:
        v = obs.get((led.at[i, "town"], led.at[i, "target_date"]))
        if v is None or np.isnan(v):
            continue
        led.at[i, "obs_precip"] = v
        led.at[i, "obs_rain"] = float(v >= cfg["target"]["rain_mm"])
        led.at[i, "obs_heavy"] = float(v >= cfg["target"]["heavy_mm"])
        led.at[i, "scored_at"] = now
        n += 1
    # Provisional: NASA IMERG satellite rain, available the day after (final scores still come from ERA5).
    m = 0
    try:
        from . import imerg
        im = imerg.truth()
        if im is not None:
            look = {(t, d.date().isoformat()): (v, pr) for t, d, v, pr in im[["town", "target_date", "obs_mm", "product"]].itertuples(index=False)}
            for i in led.index:
                v = look.get((led.at[i, "town"], led.at[i, "target_date"]))
                if v is not None and not np.isnan(v[0]):
                    if pd.isna(led.at[i, "obs_imerg"]) or led.at[i, "imerg_product"] != v[1]:
                        m += 1
                    led.at[i, "obs_imerg"], led.at[i, "imerg_product"] = round(v[0], 2), v[1]
    except Exception as e:
        log.warning("IMERG provisional scoring failed: %s", e)
    led.to_csv(LEDGER, index=False)
    return {"scored": n, "imerg_updated": m}


def _day_ranges(d: pd.DataFrame, y: pd.Series, B: int = 2000, seed: int = 20261227) -> dict:
    """95% ranges for the live scores, resampling whole days: the published forecast's skill, and its lead over
    ECMWF's ensemble in skill points. One weather system covers many districts, so districts aren't independent."""
    c = pd.DataFrame({"day": d["target_date"].astype(str), "pub": (d["p_rain"].astype(float) - y) ** 2,
                      "ens": (d["p_ecmwf_ens"].astype(float) - y) ** 2, "clim": (d["p_clim"].astype(float) - y) ** 2})
    s = c.groupby("day")[["pub", "ens", "clim"]].sum().to_numpy(float)
    b = s[np.random.default_rng(seed).integers(0, len(s), (B, len(s)))].sum(axis=1)
    ok = b[:, 2] > 0
    t, b = s.sum(axis=0), b[ok]
    if t[2] <= 0 or not len(b):
        return {}
    rng = lambda est, v: {"est": float(est), "lo": float(np.percentile(v, 2.5)), "hi": float(np.percentile(v, 97.5))}
    return {"n_days": int(len(s)), "published": rng(1 - t[0] / t[2], 1 - b[:, 0] / b[:, 2]),
            "lead_over_ens": rng((t[1] - t[0]) / t[2], (b[:, 1] - b[:, 0]) / b[:, 2])}


def ledger_summary() -> dict:
    """Headline scores use the evening issue only (same lead time every day). Off-schedule issues are kept
    and scored separately, so nothing disappears from the record."""
    every = read_ledger()
    slot = every["issue_slot"].fillna("evening")
    led = every[slot == "evening"]
    off = every[slot != "evening"]
    done = led.dropna(subset=["obs_rain"])
    summary = {"issued": int(len(led)), "scored": int(len(done)), "pending": int(len(led) - len(done)),
               "window": f"{EARLIEST_HOUR:02d}:00–{LATEST_HOUR:02d}:00 Sri Lanka time, the evening before"}
    if len(off):
        od = off.dropna(subset=["obs_rain"])
        summary["off_schedule"] = {
            "issued": int(len(off)), "scored": int(len(od)),
            "issues": [{"issued_at": a, "target_date": d, "n": int(len(g)), "lead_hours": float(g["lead_hours"].iloc[0]),
                        "method": str(g["method"].fillna("model (before hybrid)").iloc[0])}
                       for (a, d), g in off.groupby(["issued_at", "target_date"])],
            "scores": {n: scores(od["obs_rain"].astype(float), od[c].astype(float), od["p_clim"].astype(float))
                       for n, c in [("published", "p_rain"), ("markov", "p_markov")]} if len(od) else None}
    if len(done):
        y = done["obs_rain"].astype(float)
        summary["all"] = {n: scores(y, done[c].astype(float), done["p_clim"].astype(float))
                          for n, c in [("model", "p_rain"), ("markov", "p_markov"), ("climatology", "p_clim")]}
        last = done[pd.to_datetime(done["target_date"]) > pd.to_datetime(done["target_date"]).max() - timedelta(days=30)]
        summary["last30"] = {n: scores(last["obs_rain"].astype(float), last[c].astype(float), last["p_clim"].astype(float))
                             for n, c in [("model", "p_rain"), ("markov", "p_markov"), ("climatology", "p_clim")]}
        summary["first_target"] = str(done["target_date"].min())
        summary["last_target"] = str(done["target_date"].max())
        both = done.dropna(subset=["p_ecmwf_ens", "p_base"])
        if len(both):
            summary["vs_ecmwf_ens"] = {n: scores(both["obs_rain"].astype(float), both[c].astype(float), both["p_clim"].astype(float))
                                       for n, c in [("published", "p_rain"), ("model", "p_base"), ("ecmwf_ens", "p_ecmwf_ens")]}
            summary["vs_ecmwf_ens"]["ranges"] = _day_ranges(both, both["obs_rain"].astype(float))
    summary["by_method"] = {str(k): int(v) for k, v in led["method"].fillna("model (before hybrid)").value_counts().items()}
    cfg = load_config()
    prov = led.dropna(subset=["obs_imerg"])
    if len(prov):
        y = (prov["obs_imerg"].astype(float) >= cfg["target"]["rain_mm"]).astype(float)
        ents = [("published", "p_rain"), ("markov", "p_markov"), ("climatology", "p_clim")]
        if prov["p_ecmwf_ens"].notna().any():
            ents.append(("ecmwf_ens", "p_ecmwf_ens"))
        # Every forecast on the same rows: a night without the ECMWF ensemble is left out for all of them.
        same = prov[[c for _, c in ents]].notna().all(axis=1)
        prov, y = prov[same], y[same]
        out = {n: scores(y, prov[c].astype(float), prov["p_clim"].astype(float)) for n, c in ents}
        summary["provisional_imerg"] = {"n": int(len(prov)), "first_target": str(prov["target_date"].min()),
                                        "last_target": str(prov["target_date"].max()), "scores": out}
        if "ecmwf_ens" in out:
            summary["provisional_imerg"]["ranges"] = _day_ranges(prov, y)
    summary["amounts"] = amounts_record(led)
    return summary


def amounts_record(led: pd.DataFrame) -> dict | None:
    """Live record of the ≥ 10 mm and ≥ 25 mm forecasts (evening issues), against ERA5 and, provisionally, IMERG.
    Calendar odds come from the saved per-threshold climatology (all years on record, ±15 days around the date)."""
    if "p_10" not in led or led["p_10"].isna().all():
        return None
    out = {}
    for T in amounts.THRESHOLDS:
        try:
            clim = pd.read_csv(MODELS / f"climatology_{T}.csv")
        except FileNotFoundError:
            return None
        d = led.dropna(subset=[f"p_{T}"]).copy()
        d["doy"] = pd.to_datetime(d["target_date"]).dt.day_of_year
        d = d.merge(clim.rename(columns={"p": "c"}), on=["town", "doy"], how="left")
        d["c"] = d["c"].clip(lower=1e-3)
        r = {"issued": int(len(d))}
        for truth, col in (("era5", "obs_precip"), ("imerg", "obs_imerg")):
            s = d.dropna(subset=[col, "c"])
            if len(s):
                r[truth] = {"n": int(len(s)), "first_target": str(s["target_date"].min()), "last_target": str(s["target_date"].max()),
                            "published": scores((s[col].astype(float) >= T).astype(float), s[f"p_{T}"].astype(float), s["c"]),
                            "climatology": scores((s[col].astype(float) >= T).astype(float), s["c"], s["c"])}
        out[str(T)] = r
    return out


def amounts_tonight() -> dict:
    """One-off for the evening the amounts went live: add ≥ 10 / ≥ 25 mm chances to the forecast already on the
    site, using the professional forecasts saved with it, without changing the saved (scored) forecast."""
    f = json.loads((SITE_DATA / "forecast.json").read_text())
    A = amounts.load()
    if A is None:
        raise RuntimeError("amounts models not trained")
    L = read_ledger()
    L = L[(L["target_date"] == f["target_date"]) & (L["issue_slot"].fillna("evening") == "evening")]
    if not len(L):
        raise RuntimeError(f"no saved evening forecast for {f['target_date']}")
    L = L.sort_values("issued_at").groupby("town").tail(1).set_index("town")
    live = fetch_live(Client(budget=1000))
    meta, today = predict_frame(live, pd.Timestamp(f["issue_date"]))
    today = today[today["town"].isin(L.index)].copy()
    for c in ("p_rain", "p_heavy", *hybrid.NWP):   # the published chances and the saved professional forecasts
        today[c] = today["town"].map(L[c]).astype(float) if c in L else np.nan
    today = amounts.add(today, today, A)
    doy = pd.Timestamp(f["target_date"]).day_of_year
    clim = {T: A["clim"][T][A["clim"][T]["doy"] == doy].set_index("town")["p"] for T in amounts.THRESHOLDS}
    by = today.set_index("town")
    for t in f["towns"]:
        if t["town"] in by.index:
            r = by.loc[t["town"]]
            t["p_10"], t["p_25"] = round(float(r.p_10), 3), round(float(r.p_25), 3)
            for T in amounts.THRESHOLDS:
                v = clim[T].get(t["town"])
                t[f"p_clim_{T}"] = None if v is None or pd.isna(v) else round(float(v), 4)
    try:   # towns inside districts: their own models with the same inputs
        pl = {p["name"]: p for p in predict_places(live, pd.Timestamp(f["issue_date"]), meta)}
        for p in f.get("places", []):
            q = pl.get(p["name"])
            if q and q.get("p_10") is not None:
                p["p_10"], p["p_25"] = q["p_10"], q["p_25"]
    except Exception as e:
        log.warning("town amounts failed: %s", e)
    lt = landslide.add(today.assign(p_base_heavy=today["town"].map(L["p_base_heavy"]).astype(float)), landslide.load()).set_index("town")
    for t in f["towns"]:
        if t["town"] in lt.index:
            t.update(landslide_fields(lt.loc[t["town"]]))
    f["landslide"] = landslide_meta()
    f["amounts"] = amounts_meta(A)
    f["amounts_added_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    (SITE_DATA / "forecast.json").write_text(json.dumps(f, indent=1))
    log.info("amounts added to the forecast for %s", f["target_date"])
    return f


def landslide_fields(r) -> dict:
    """Landslide rain watch per district: the five professional forecasts' rain (mm), how many reach each NBRO
    amount, and the tested chance where a level passed its test."""
    g = lambda c: None if pd.isna(getattr(r, c, np.nan)) else float(getattr(r, c))
    out = {"nwp_mm": {c[4:]: (None if g(c) is None else round(g(c), 1)) for c in hybrid.NWP}}
    for T in landslide.LEVELS:
        n, p = g(f"nwp_n_{T}"), g(f"p_{T}")
        out[f"nwp_n_{T}"] = None if n is None else int(n)
        out[f"p_{T}"] = None if p is None else round(p, 4)
    return out


def landslide_meta() -> dict | None:
    L = landslide.load()
    if L is None:
        return None
    rep = {}
    try:
        rep = json.loads((REPORTS / "landslide.json").read_text())
    except Exception:
        pass
    return {"prone": L["prone"], "show": L["show"], "test_period": rep.get("test_period"),
            "levels": {k: {"name": v["name"], "events_test": v["events_test"], "decision": v["decision"]}
                       for k, v in (rep.get("levels") or {}).items()}}


def amount_fields(r) -> dict:
    """Chances of ≥ 10 and ≥ 25 mm for forecast.json (None before the amounts models exist)."""
    g = lambda c: None if pd.isna(getattr(r, c, np.nan)) else round(float(getattr(r, c)), 3)
    return {"p_10": g("p_10"), "p_25": g("p_25")}


def amounts_meta(A) -> dict | None:
    """Which amount thresholds passed their test (only those are shown) and their tested skill, for the site."""
    if A is None:
        return None
    rep = {}
    try:
        rep = json.loads((REPORTS / "amounts.json").read_text())["thresholds"]
    except Exception:
        pass
    out = {}
    for T in amounts.THRESHOLDS:
        r = rep.get(str(T), {}); f = r.get("fair") or {}
        sk = ((f.get("bootstrap") or {}).get("skill") or {}).get("hybrid")
        auc = ((((f.get("imerg") or {}).get("ranking") or {}).get("auc") or {}).get("hybrid"))
        out[str(T)] = {"show": bool(A["meta"]["show"].get(str(T))), "skill": sk, "imerg_auc": auc,
                       "test_period": f.get("test_period"), "base_rate": r.get("base_rate_test")}
    return out


def predict_places(live: pd.DataFrame, issue_date: pd.Timestamp, meta: dict, offline: bool = False) -> list[dict]:
    """Forecasts for the towns inside each district (config/places.csv).

    Same model as the districts, fed with each town's own recent weather. Not separately backtested:
    the published scores are for the 25 district points.
    """
    places = load_places()
    if places is None:
        return []
    rain = lgb.Booster(model_file=str(MODELS / "rain.txt"))
    heavy = lgb.Booster(model_file=str(MODELS / "heavy.txt"))
    districts = live[live["town"].isin(meta["towns"])]
    places = places[places["district"].isin(meta["towns"])]
    if offline:  # no network: stand in each town's parent district series (keeps the pipeline testable)
        parts = []
        for r in places.itertuples():
            d = districts[districts["town"] == r.district].copy()
            d["town"], d["elevation"] = r.name, np.nan
            parts.append(d)
        place_live = pd.concat(parts, ignore_index=True)
    else:
        place_live = fetch_live_places(Client(budget=4000), places)
    feat = build_points(districts, place_live, places)
    today = feat[feat["date"] == issue_date].copy()
    X = today.reindex(columns=meta["features"])
    today["p_rain"] = rain.predict(X)
    today["p_heavy"] = heavy.predict(X)
    nwp = None
    if not offline:
        try:
            pts = places.rename(columns={"name": "key"})[["key", "lat", "lon"]]
            nwp = livenwp.deterministic(Client(budget=1500), pts, today["target_date"].iloc[0])
        except Exception as e:
            log.warning("town professional forecasts failed: %s", e)
    today = add_hybrid(today.assign(key=today["town"]), nwp)
    today = amounts.add(today, today, amounts.load())
    clim = town_climatology(today["target_date"].iloc[0])
    def c(name, k):
        v = clim.get(name, {}).get(k)
        return None if v is None or pd.isna(v) else round(float(v), 4)
    return [{"name": r.town, "district": r.district, "lat": round(float(r.lat), 4), "lon": round(float(r.lon), 4),
             "elevation": None if pd.isna(r.elevation) else round(float(r.elevation)),
             "p_rain": round(float(r.p_rain), 3), "p_heavy": round(float(r.p_heavy), 4),
             "p_clim": c(r.town, "rain"), "p_clim_heavy": c(r.town, "heavy"),
             "today_precip": None if pd.isna(r.precip) else round(float(r.precip), 1), "method": r.method,
             **amount_fields(r)}
            for r in today.sort_values(["district", "town"]).itertuples()]


def town_climatology(target: pd.Timestamp, window: int = 15) -> dict:
    """Each town's calendar odds for the target date: share of days within ±window days of the same day of
    year with ≥ rain_mm / ≥ heavy_mm, from the town's own record (2014 onwards, days before the target)."""
    from .fetch import load_place_history
    cfg = load_config()
    try:
        ph = load_place_history()
    except Exception:
        ph = None
    if ph is None:
        return {}
    ph = ph[ph["date"] < target].dropna(subset=["precip"])
    doy = ph["date"].dt.day_of_year.to_numpy()
    d = abs(doy - target.day_of_year)
    near = np.minimum(d, 366 - d) <= window
    sub = ph[near]
    g = sub.groupby("town")["precip"]
    return {t: {"rain": float((v >= cfg["target"]["rain_mm"]).mean()), "heavy": float((v >= cfg["target"]["heavy_mm"]).mean())}
            for t, v in g}
