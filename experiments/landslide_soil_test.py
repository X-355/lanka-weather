"""The soil-moisture landslide test, exactly as fixed in landslide_soil_RULES.md. Writes reports/experiments/landslide_soil.json."""
from __future__ import annotations

import json
from datetime import datetime, timezone

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

from landslide_soil import OUT, ROOT, SM, SOIL
from lankaweather.fetch import load_history
from lankaweather.landslide import PRONE

START = pd.Timestamp("2001-01-01")
NO_TRIGGER = {"construction"}
SZ = [f"{c}_00" for c in SM]
N_BOOT, SEED, MIN_EVENTS = 2000, 0, 20


def labels(shift: int = 0, source: str | None = None) -> tuple[pd.DataFrame, pd.Timestamp]:
    r = pd.read_csv(OUT / "records.csv", dtype=str)
    r["date"] = pd.to_datetime(r["date"])
    end = r["date"].max()   # last day with any Sri Lankan record, before any filtering
    if "trigger" in r:
        r = r[~((r["source"] == "NASA GLC") & r["trigger"].fillna("").isin(NO_TRIGGER))]
    if source:
        r = r[r["source"] == source]
    r = r[r["district"].isin(PRONE)]
    ev = r.assign(date=r["date"] - pd.Timedelta(days=shift))[["district", "date"]].drop_duplicates()
    return ev.assign(y=1), end


def panel() -> pd.DataFrame:
    h = load_history()
    h = h[h["town"].isin(PRONE)][["town", "date", "precip"]].rename(columns={"town": "district"})
    h["date"] = pd.to_datetime(h["date"])
    h = h.sort_values(["district", "date"])
    g = h.groupby("district")["precip"]
    h["r1"] = h["precip"]
    h["r3"] = g.transform(lambda s: s.rolling(3, min_periods=3).sum())
    h["rant"] = g.transform(lambda s: s.shift(3).rolling(28, min_periods=28).sum())
    soil = []
    for d in PRONE:
        for p in sorted((SOIL / d).glob("*.parquet")):
            soil.append(pd.read_parquet(p).assign(district=d))
    s = pd.concat(soil)
    s["date"] = pd.to_datetime(s["date"])
    df = h.merge(s[["district", "date", *SZ]], on=["district", "date"], how="left")
    return df[df["date"] >= START]


def features(df: pd.DataFrame, train: pd.DataFrame, soil: bool) -> np.ndarray:
    cols = [np.log1p(df["r1"]), np.log1p(df["r3"]), np.log1p(df["rant"])]
    if soil:
        st = train.groupby("district")[SZ].agg(["mean", "std"])
        for c in SZ:
            z = (df[c] - df["district"].map(st[(c, "mean")])) / df["district"].map(st[(c, "std")])
            cols += [z, np.log1p(df["r1"]) * z]
    X = np.column_stack(cols)
    return X


def fit_predict(train, test, soil):
    Xtr, Xte = features(train, train, soil), features(test, train, soil)
    mu, sd = Xtr.mean(0), Xtr.std(0) + 1e-9
    D = pd.get_dummies(pd.Categorical(train["district"], categories=PRONE)).to_numpy(float)
    Dt = pd.get_dummies(pd.Categorical(test["district"], categories=PRONE)).to_numpy(float)
    m = LogisticRegression(C=1.0, max_iter=5000).fit(np.c_[(Xtr - mu) / sd, D], train["y"])
    return m.predict_proba(np.c_[(Xte - mu) / sd, Dt])[:, 1]


def boot(test, pa, pb):
    rng = np.random.default_rng(SEED)
    dates = test["date"].to_numpy()
    u, inv = np.unique(dates, return_inverse=True)
    idx_by = pd.Series(np.arange(len(test))).groupby(inv).apply(np.array).to_numpy()
    y = test["y"].to_numpy()
    aucb, dauc = [], []
    for _ in range(N_BOOT):
        pick = np.concatenate(idx_by[rng.integers(0, len(u), len(u))])
        if y[pick].min() == y[pick].max():
            continue
        a, b = roc_auc_score(y[pick], pa[pick]), roc_auc_score(y[pick], pb[pick])
        aucb.append(b); dauc.append(b - a)
    q = lambda v: [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))]
    return q(aucb), q(dauc)


def run_once(shift=0, source=None, full=True):
    ev, end = labels(shift, source)
    df = panel()
    df = df[df["date"] <= end].merge(ev, on=["district", "date"], how="left").fillna({"y": 0})
    df["y"] = df["y"].astype(int)
    df = df.dropna(subset=["r1", "r3", "rant", *SZ])
    evd = df.loc[df["y"] == 1, "date"].sort_values().to_numpy()
    cutoff = pd.Timestamp(evd[int(np.floor(len(evd) * 2 / 3))])
    train, test = df[df["date"] < cutoff], df[df["date"] >= cutoff]
    pa, pb = fit_predict(train, test, False), fit_predict(train, test, True)
    y = test["y"].to_numpy()
    out = {"cutoff": str(cutoff.date()), "end": str(end.date()), "train_days": int(len(train)), "train_events": int(train["y"].sum()),
           "test_days": int(len(test)), "test_events": int(y.sum()),
           "auc_rain_only": float(roc_auc_score(y, pa)), "auc_soil_rain": float(roc_auc_score(y, pb))}
    out["auc_diff"] = out["auc_soil_rain"] - out["auc_rain_only"]
    ba, bb = np.mean((pa - y) ** 2), np.mean((pb - y) ** 2)
    out["brier_skill_vs_rain_only"] = float(1 - bb / ba)
    nbro = test["r1"].to_numpy() >= 75
    out["nbro_75mm"] = {"event_days_flagged": float(nbro[y == 1].mean()) if y.sum() else None,
                        "flagged_days_with_record": float(y[nbro].mean()) if nbro.any() else None, "flagged_days": int(nbro.sum())}
    if full:
        out["auc_soil_rain_95"], out["auc_diff_95"] = boot(test, pa, pb)
    return out


def main():
    res = run_once()
    passed = {"enough_events": res["test_events"] >= MIN_EVENTS,
              "auc_above_chance": res["auc_soil_rain_95"][0] > 0.5,
              "soil_adds_to_rain": res["auc_diff_95"][0] > 0,
              "brier_better_than_rain_only": res["brier_skill_vs_rain_only"] > 0}
    report = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
              "rules": "experiments/landslide_soil_RULES.md", "main": res, "checks": passed, "passed": all(passed.values()),
              "reference_only": {"record_on_next_day": run_once(shift=1, full=False),
                                 "DesInventar_only": run_once(source="DesInventar", full=False)}}
    try:
        report["reference_only"]["NASA_GLC_only"] = run_once(source="NASA GLC", full=False)
    except Exception as e:  # too few records for its own split
        report["reference_only"]["NASA_GLC_only"] = {"error": str(e)[:200]}
    p = ROOT / "reports/experiments/landslide_soil.json"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(report, indent=1))
    print(json.dumps(report, indent=1))
