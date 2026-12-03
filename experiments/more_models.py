"""Experiment: does blending more professional weather models improve the hybrid?

Today's hybrid corrects the Weather Lab probability with three day-ahead rain forecasts (ECMWF, GFS, ICON).
Big forecast providers blend many more. This tests whether adding other freely archived models helps, before
anything changes on the site.

Candidate models (Open-Meteo Previous Runs API, day-ahead "previous_day1" archive, like the current three):
  UK Met Office global, JMA GSM (Japan), ECMWF AIFS (ECMWF's AI model), Canada GEM, Météo-France ARPEGE.
A model is only used where its archive actually exists; coverage is reported.

Rules, fixed before running (same honesty rules as hybrid.py):
- Inputs: the saved backtest predictions (reports/test_predictions.parquet: Weather Lab evaluation-model
  probabilities, ERA5 outcome, the three current models) joined with the extra archives by district and day.
- Every comparison uses identical rows: district-days where every model in that comparison has a forecast.
- Strict forward split by day: fit on the first half of the days, score on the second half only.
- Model choice uses the fit half only (greedy forward selection, scored on the last third of the fit half;
  a model joins only if it cuts that Brier score by at least 0.2%). The test half is touched once, at the end.
- Adopt a bigger blend only if, on the test half:
    1. Brier skill vs ERA5 improves on the current 3-model hybrid, with the 95% range of the gain (resampling
       whole days, 1,000 times) above zero; and
    2. it ranks rain days at least as well against NASA's satellite rain (IMERG AUC not lower by more than
       0.002, which is within day-to-day noise).
  Otherwise the site keeps the current hybrid.

Usage:  python experiments/more_models.py fetch     (downloads archives; resumable)
        python experiments/more_models.py analyze   (writes reports/experiments/more_models.json)
"""
from __future__ import annotations

import json
import logging
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from lankaweather.config import load_config, towns  # noqa: E402
from lankaweather.http import Client, openmeteo_weight, BudgetExhausted, RateLimited  # noqa: E402

log = logging.getLogger("more_models")
URL = "https://previous-runs-api.open-meteo.com/v1/forecast"
CANDIDATES = {
    "ukmo_global_deterministic_10km": "UK Met Office global",
    "jma_gsm": "JMA GSM (Japan)",
    "ecmwf_aifs025_single": "ECMWF AIFS (AI model)",
    "gem_global": "Canada GEM",
    "meteofrance_arpege_world": "Météo-France ARPEGE",
}
BASE = ["nwp_ecmwf_ifs025", "nwp_gfs_seamless", "nwp_icon_seamless"]
OUT_DIR = ROOT / "data" / "experiments" / "nwp_extra"
REPORT = ROOT / "reports" / "experiments" / "more_models.json"
EPS = 1e-4


# ----------------------------------------------------------------------------- fetch

def fetch() -> None:
    cfg = load_config()
    client = Client(budget=float(sys.argv[2]) if len(sys.argv) > 2 else 4000)
    start, end = date(2024, 1, 1), date.today() - timedelta(days=1)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for town in towns():
        path = OUT_DIR / f"{town.key}.parquet"
        frames = []
        for m in CANDIDATES:   # one model per request: a model with no archive can't break the others
            if path.exists() and m in pd.read_parquet(path).columns:
                continue
            try:
                p = client.get_json(URL, {"latitude": town.lat, "longitude": town.lon, "hourly": "precipitation_previous_day1",
                                          "models": m, "start_date": start.isoformat(), "end_date": end.isoformat(),
                                          "timezone": cfg["timezone"]},
                                    weight=openmeteo_weight(1, (end - start).days + 1) * 2)
            except (BudgetExhausted, RateLimited) as e:
                log.warning("stopping early: %s", e)
                _save(path, frames)
                return
            except Exception as e:  # model not offered by the archive, etc.
                log.warning("%s %s: %s", town.key, m, e)
                continue
            h = p.get("hourly", {})
            hf = pd.DataFrame({"time": pd.to_datetime(h.get("time", [])),
                               m: pd.to_numeric(pd.Series(h.get("precipitation_previous_day1")), errors="coerce")})
            hf["date"] = hf["time"].dt.normalize()
            # A day counts only if all 24 hours are present.
            frames.append(hf.groupby("date")[m].agg(lambda x: x.sum() if x.notna().sum() == 24 else np.nan))
            log.info("%s %s: %d days with data", town.key, m, int(frames[-1].notna().sum()))
        _save(path, frames)


def _save(path: Path, frames: list) -> None:
    if not frames:
        return
    new = pd.concat(frames, axis=1).reset_index()
    if path.exists():
        new = pd.read_parquet(path).merge(new, on="date", how="outer")
    new.to_parquet(path, index=False)


# ----------------------------------------------------------------------------- analyze

def _logit(p):
    p = np.clip(np.asarray(p, float), EPS, 1 - EPS)
    return np.log(p / (1 - p))


def X(df, cols):
    return np.c_[_logit(df["p_rain"]), *[np.log1p(np.clip(df[c].to_numpy(float), 0, None)) for c in cols]]


def fitpred(tr, te, cols):
    m = LogisticRegression(C=1.0, max_iter=2000).fit(X(tr, cols), tr["y_rain"].astype(int))
    return m.predict_proba(X(te, cols))[:, 1]


def brier(p, y):
    return float(np.mean((np.asarray(p) - np.asarray(y)) ** 2))


def boot_gain(te, pa, pb, n=1000, seed=0):
    """Brier skill gain of b over a vs climatology, resampling whole days. Returns (gain, lo, hi)."""
    d = pd.DataFrame({"day": te["target_date"].to_numpy(), "a": (pa - te["y_rain"]) ** 2, "b": (pb - te["y_rain"]) ** 2,
                      "c": (te["p_clim"] - te["y_rain"]) ** 2})
    g = d.groupby("day")[["a", "b", "c"]].sum()
    gain = lambda s: (s["a"] - s["b"]).sum() / s["c"].sum()
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(g), (n, len(g)))
    sims = [(g["a"].to_numpy()[i].sum() - g["b"].to_numpy()[i].sum()) / g["c"].to_numpy()[i].sum() for i in idx]
    return float(gain(g)), float(np.percentile(sims, 2.5)), float(np.percentile(sims, 97.5))


def auc_imerg(te, p):
    ok = te["imerg_mm"].notna()
    y = (te.loc[ok, "imerg_mm"] >= 1).astype(int)
    return float(roc_auc_score(y, np.asarray(p)[ok.to_numpy()])) if y.nunique() == 2 else None


def analyze() -> None:
    t = pd.read_parquet(ROOT / "reports" / "test_predictions.parquet").dropna(subset=BASE[:1])
    extra = []
    for f in sorted(OUT_DIR.glob("*.parquet")):
        e = pd.read_parquet(f).rename(columns={"date": "target_date"})
        e["town"] = f.stem
        extra.append(e)
    ex = pd.concat(extra, ignore_index=True).rename(columns={m: f"nwp_{m}" for m in CANDIDATES})
    d = t.merge(ex, on=["town", "target_date"], how="left")
    im = pd.read_parquet(ROOT / "data" / "raw" / "imerg" / "daily.parquet").rename(columns={"date": "target_date"})
    d = d.merge(im[["town", "target_date", "imerg_mm"]], on=["town", "target_date"], how="left")
    for c in BASE[1:]:
        d[c] = d[c].fillna(d["nwp_ecmwf_ifs025"])   # same fallback as production
    cand = [f"nwp_{m}" for m in CANDIDATES if f"nwp_{m}" in d]
    coverage = {c[4:]: {"label": CANDIDATES[c[4:]], "days_with_data": int(d.dropna(subset=[c])["target_date"].nunique()),
                        "first": str(d.dropna(subset=[c])["target_date"].min().date()) if d[c].notna().any() else None}
                for c in cand}
    usable = [c for c in cand if coverage[c[4:]]["days_with_data"] >= 240]
    out = {"rules": __doc__.split("Rules, fixed before running")[1].split("Usage:")[0].strip(), "coverage": coverage,
           "usable": [c[4:] for c in usable], "single_model_tests": {}, "selected": None, "decision": None}

    def split(rows):
        days = np.sort(rows["target_date"].unique()); cut = days[len(days) // 2]
        return rows[rows["target_date"] < cut], rows[rows["target_date"] >= cut], cut

    def compare(cols):
        rows = d.dropna(subset=cols).copy()
        tr, te, cut = split(rows)
        pa, pb = fitpred(tr, te, BASE), fitpred(tr, te, BASE + cols)
        g, lo, hi = boot_gain(te, pa, pb)
        ai, bi = auc_imerg(te, pa), auc_imerg(te, pb)
        clim = brier(te["p_clim"], te["y_rain"])
        return {"rows_test": int(len(te)), "days_test": int(te["target_date"].nunique()), "test_from": str(pd.Timestamp(cut).date()),
                "skill_current": round(1 - brier(pa, te["y_rain"]) / clim, 4), "skill_bigger": round(1 - brier(pb, te["y_rain"]) / clim, 4),
                "gain": round(g, 4), "gain_95": [round(lo, 4), round(hi, 4)],
                "imerg_auc_current": round(ai, 4) if ai else None, "imerg_auc_bigger": round(bi, 4) if bi else None}

    for c in usable:
        out["single_model_tests"][c[4:]] = compare([c])
    # Forward selection on the fit half only (inner split: first two thirds fit, last third validates).
    if usable:
        rows = d.dropna(subset=usable)
        fit_half, _, _ = split(rows)
        days = np.sort(fit_half["target_date"].unique()); cut2 = days[2 * len(days) // 3]
        a, v = fit_half[fit_half["target_date"] < cut2], fit_half[fit_half["target_date"] >= cut2]
        chosen, best = [], brier(fitpred(a, v, BASE), v["y_rain"])
        while True:
            trials = {c: brier(fitpred(a, v, BASE + chosen + [c]), v["y_rain"]) for c in usable if c not in chosen}
            if not trials:
                break
            c, b = min(trials.items(), key=lambda kv: kv[1])
            if b > best * (1 - 0.002):
                break
            chosen.append(c); best = b
        out["selected"] = [c[4:] for c in chosen]
        if chosen:
            res = compare(chosen)
            out["selected_test"] = res
            ok = res["gain_95"][0] > 0 and (res["imerg_auc_bigger"] or 0) >= (res["imerg_auc_current"] or 0) - 0.002
            out["decision"] = "adopt" if ok else "keep current hybrid"
        else:
            out["decision"] = "keep current hybrid (no extra model helped on the fit half)"
    else:
        out["decision"] = "keep current hybrid (not enough archive for any extra model)"
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    {"fetch": fetch, "analyze": analyze}[sys.argv[1]]()
