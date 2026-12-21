"""Landslide test v2: scoring exactly as RULES.md ("NBRI's warnings, rolled up", "Scoring", "Pass marks").

Used unchanged for the "already seen" re-run of model 1, the January progress reports and the verdict.
Input: a frame with one row per district and target day: date, district, p (the model's chance), and optionally
missing (True where the evening's save for this model is missing). Truth and NBRI come from the repo files.
"""
from __future__ import annotations

import json
import os

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SEED = 20261221
N_BOOT = 2000
CAL_START, CAL_END = "2018-01-01", "2026-11-30"


# ---------------------------------------------------------------- inputs
def truth() -> pd.DataFrame:
    return pd.read_csv(f"{ROOT}/data/landslide_events/v2_district_truth.csv", dtype={"window": str, "ref_window": str},
                       keep_default_na=False)


def ds_district() -> dict:
    ds = pd.read_csv(f"{ROOT}/config/ds_divisions.csv")
    return {r.adm3_pcode: r.adm2_name.lower().replace(" ", "_") for r in ds.itertuples()}


def nbri_district(col: str = "nbro_main") -> pd.DataFrame:
    """District level = highest level NBRI gave any DS of the district (warnings issued by 16:00 on D−1);
    share = share of the district's DS divisions at that level; unknown (-1) if any DS of the district is unknown."""
    n = pd.read_csv(f"{ROOT}/data/landslide_warnings/nbro_states.csv.gz")
    n["district"] = n.ds_pcode.map(ds_district())
    g = n.groupby(["date", "district"])[col]
    out = pd.DataFrame({"unknown": g.apply(lambda x: bool((x < 0).any())), "level": g.max(), "n": g.size()})
    top = n.merge(out["level"].rename("top").reset_index(), on=["date", "district"])
    out["at_top"] = top[top[col] == top["top"]].groupby(["date", "district"]).size()
    out = out.reset_index()
    out["share"] = out.at_top / out.n
    out.loc[out.unknown, ["level", "share"]] = -1
    out["step"] = np.where(out.unknown, -1, out.level * 1000 + np.round(out.share * 999))
    return out[["date", "district", "level", "share", "step"]]


def calendar() -> pd.DataFrame:
    t = truth()
    t = t[(t.date >= CAL_START) & (t.date <= CAL_END) & (t.label.astype(int) >= 0)].copy()
    t["month"] = pd.to_datetime(t.date).dt.month
    t["y"] = (t.label.astype(int) == 1).astype(float)
    return t.groupby(["district", "month"]).y.mean().rename("clim").reset_index()


# ---------------------------------------------------------------- units
def units(pred: pd.DataFrame, truth_col: str = "label", window_col: str = "window",
          nbri_col: str = "nbro_main") -> tuple[pd.DataFrame, dict]:
    """Join predictions, truth, NBRI and calendar; collapse landslide windows into one unit; drop unknowns.
    Returns the scored units and counts of what was left out, by cause."""
    t = truth()[["date", "district", truth_col, window_col]].rename(columns={truth_col: "label", window_col: "win"})
    t["label"] = t.label.astype(int)
    df = pred.merge(t, on=["date", "district"], how="left")
    nb = nbri_district(nbri_col)
    df = df.merge(nb, on=["date", "district"], how="left")
    df["month"] = pd.to_datetime(df.date).dt.month
    df = df.merge(calendar(), on=["district", "month"], how="left")
    if "missing" not in df:
        df["missing"] = False
    df["missing"] = df["missing"].fillna(False) | df.p.isna()
    df["step"] = df["step"].fillna(-1)
    left = {"truth_unknown_days": int((df.label < 0).sum()), "nbri_unknown_days": int((df.step < 0).sum()),
            "missing_save_days": int(df.missing.sum())}
    df["win"] = df["win"].fillna("")
    single = df[df.win == ""].copy()
    single = single[(single.label >= 0) & (single.step >= 0) & ~single.missing]
    single["p_any"], single["clim_any"], single["n_days"] = single.p, single.clim, 1
    rows = []
    for wid, g in df[df.win != ""].groupby("win"):
        ok = (g.step >= 0).all() and not g.missing.any()
        if not ok:
            left["windows_left_out"] = left.get("windows_left_out", 0) + 1
            continue
        rows.append({"date": g.date.min(), "district": g.district.iloc[0], "label": 1, "win": wid,
                     "p": g.p.max(), "p_any": 1 - np.prod(1 - g.p.values),
                     "clim": g.clim.max(), "clim_any": 1 - np.prod(1 - g.clim.values),
                     "step": g.step.max(), "level": g.level.max(), "n_days": len(g)})
    u = pd.concat([single, pd.DataFrame(rows)], ignore_index=True)
    return u[["date", "district", "label", "win", "p", "p_any", "clim", "clim_any", "step", "level", "n_days"]], left


# ---------------------------------------------------------------- measures
def auc(score: np.ndarray, y: np.ndarray) -> float:
    """Ranking AUC with ties counting half (average ranks)."""
    s = pd.Series(score).rank(method="average").values
    npos = y.sum()
    nneg = len(y) - npos
    if npos == 0 or nneg == 0:
        return np.nan
    return float((s[y == 1].sum() - npos * (npos + 1) / 2) / (npos * nneg))


def step_match(p: np.ndarray, nbri_step: np.ndarray) -> np.ndarray:
    """Bin the chances into exactly as many steps as NBRI's ranking has on these units, each used exactly as often as
    NBRI's step of the same rank; lowest chances fill the lowest step; equal chances at a boundary go to the lower step."""
    vals, counts = np.unique(nbri_step, return_counts=True)
    cum = np.cumsum(counts)
    out = np.empty(len(p), dtype=float)
    order = np.argsort(p, kind="mergesort")
    sp = p[order]
    s, filled, i = 0, 0, 0
    while i < len(sp):
        j = i
        while j + 1 < len(sp) and sp[j + 1] == sp[i]:
            j += 1
        out[order[i:j + 1]] = vals[s]
        filled += j - i + 1
        while s < len(vals) - 1 and filled >= cum[s]:
            s += 1
        i = j + 1
    return out


def four_levels(p: np.ndarray, level: np.ndarray) -> np.ndarray:
    """Part A's level matching (reference only): four levels used as often as NBRI's levels."""
    n3, n2, n1 = (level >= 3).sum(), (level >= 2).sum(), (level >= 1).sum()
    o = np.argsort(-p, kind="mergesort")
    lv = np.zeros(len(p), int)
    lv[o[:n1]] = 1
    lv[o[:n2]] = 2
    lv[o[:n3]] = 3
    return lv


def equal_effort(p: np.ndarray, level: np.ndarray) -> np.ndarray:
    k = int((level >= 1).sum())
    w = np.zeros(len(p), bool)
    w[np.argsort(-p, kind="mergesort")[:k]] = True
    return w


def measures(u: pd.DataFrame) -> dict:
    y = u.label.values.astype(int)
    p, step, lev = u.p.values, u.step.values, u.level.values.astype(int)
    ms = step_match(p, step)
    warn = equal_effort(p, lev)
    bm = np.mean((u.p_any.values - y) ** 2)
    bc = np.mean((u.clim_any.values - y) ** 2)
    return {"auc_step_model": auc(ms, y), "auc_step_nbri": auc(step, y),
            "hit_model": float(warn[y == 1].mean()) if y.sum() else np.nan,
            "hit_nbri": float((lev >= 1)[y == 1].mean()) if y.sum() else np.nan,
            "brier_skill": float(1 - bm / bc) if bc > 0 else np.nan}


def score(pred: pd.DataFrame, reference: bool = True) -> dict:
    u, left = units(pred)
    y = u.label.values.astype(int)
    pt = measures(u)
    res = {"n_units": int(len(u)), "n_landslide_units": int(y.sum()),
           "n_landslide_days": int(((u.label == 1) & (u.win == "")).sum()), "n_landslide_windows": int((u.win != "").sum()),
           "left_out": left, "nbri_steps": int(len(np.unique(u.step))),
           **{k: v for k, v in pt.items()},
           "auc_diff": pt["auc_step_model"] - pt["auc_step_nbri"], "hit_diff": pt["hit_model"] - pt["hit_nbri"]}
    # bootstrap: whole days (a window goes with its first day)
    rng = np.random.default_rng(SEED)
    di = pd.factorize(u.date)[0]
    by_day = [np.where(di == k)[0] for k in range(di.max() + 1)]
    ad, hd, bs = [], [], []
    for _ in range(N_BOOT):
        b = np.concatenate([by_day[k] for k in rng.integers(0, len(by_day), len(by_day))])
        ub = u.iloc[b]
        if ub.label.sum() == 0:
            continue
        m = measures(ub)
        ad.append(m["auc_step_model"] - m["auc_step_nbri"])
        hd.append(m["hit_model"] - m["hit_nbri"])
        bs.append(m["brier_skill"])
    q = lambda a: [float(np.percentile(a, 2.5)), float(np.percentile(a, 97.5))]
    res.update({"auc_diff_95": q(ad), "hit_diff_95": q(hd), "brier_skill_95": q(bs)})
    res["claim1_checks"] = {"at_least_100_units": res["n_landslide_units"] >= 100,
                            "beats_calendar": res["brier_skill_95"][0] > 0,
                            "auc_not_worse_than_nbri_by_0.05": res["auc_diff_95"][0] > -0.05,
                            "hit_not_worse_than_nbri_by_10_points": res["hit_diff_95"][0] > -0.10}
    res["claim1_useful"] = all(res["claim1_checks"].values())
    res["claim2_checks"] = {"auc_above_nbri": res["auc_diff_95"][0] > 0, "hit_above_nbri": res["hit_diff_95"][0] > 0,
                            "beats_calendar": res["brier_skill_95"][0] > 0}
    res["claim2_better_than_nbri"] = res["claim1_checks"]["at_least_100_units"] and all(res["claim2_checks"].values())
    if reference:
        res["reference"] = references(pred, u)
    return res


def references(pred: pd.DataFrame, u: pd.DataFrame) -> dict:
    y = u.label.values.astype(int)
    lv4 = four_levels(u.p.values, u.level.values.astype(int))
    ref = {"auc_full_detail_model": auc(u.p.values, y),
           "auc_four_levels_model": auc(lv4.astype(float), y), "auc_four_levels_nbri": auc(u.level.values.astype(float), y)}
    u8, _ = units(pred, nbri_col="nbro_ref_0800")
    m8 = measures(u8)
    ref["nbri_with_updates_to_0800"] = {"auc_step_nbri": m8["auc_step_nbri"], "auc_step_model": m8["auc_step_model"],
                                        "hit_nbri": m8["hit_nbri"], "hit_model": m8["hit_model"]}
    ur, _ = units(pred, truth_col="ref_label", window_col="ref_window")
    mr = measures(ur)
    ref["landslides_and_rock_falls_only"] = {"n_landslide_units": int(ur.label.sum()), **mr}
    bins = np.array([0, .01, .02, .05, .1, .2, .5, 1.0001])
    k = np.digitize(u.p_any.values, bins) - 1
    ref["reliability"] = [{"from": float(bins[i]), "to": float(min(bins[i + 1], 1)), "n": int((k == i).sum()),
                           "mean_chance": float(u.p_any.values[k == i].mean()), "share_true": float(y[k == i].mean())}
                          for i in range(len(bins) - 1) if (k == i).any()]
    warn = equal_effort(u.p.values, u.level.values.astype(int))
    per = []
    for d, g in u.assign(warn=warn).groupby("district"):
        per.append({"district": d, "units": int(len(g)), "landslide_units": int(g.label.sum()),
                    "nbri_yellow_or_higher": float((g.level >= 1).mean()), "nbri_amber_or_higher": float((g.level >= 2).mean()),
                    "nbri_red": float((g.level >= 3).mean()), "model_warned_equal_effort": float(g.warn.mean())})
    ref["how_often_each_district_was_warned"] = per
    return ref


def dump(res: dict, path: str) -> None:
    def conv(o):
        if isinstance(o, (np.floating, np.integer)):
            return o.item()
        if isinstance(o, np.bool_):
            return bool(o)
        return str(o)
    json.dump(res, open(path, "w"), indent=1, default=conv)
