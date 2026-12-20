"""Landslide area test, Part A: scored exactly as experiments/landslide_area/RULES.md (+ Amendment 1) says.

Inputs (all committed before this script ran): truth_ds_day.csv.gz, nbro_states.csv.gz, data/raw/era5_hourly_ds.
Rain convention: Open-Meteo hourly precipitation stamped t = rain in the hour ending at t (Sri Lanka time).
"Rain to 16:00 on D-1" = hours stamped up to and including 16:00 on D-1."""
import csv, glob, gzip, json, os
from datetime import date
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
import lightgbm as lgb

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SEED = 20261221
TRAIN = ("2018-01-01", "2022-12-31")
TEST = ("2023-01-01", "2026-11-30")

# ------------------------------------------------------------------ rain windows per cell
cells = pd.read_csv(f"{ROOT}/data/raw/era5_hourly_ds/ds_cells.csv")
rain = {}
for (la, lo), _ in cells.groupby(["cell_lat", "cell_lon"]):
    fs = sorted(glob.glob(f"{ROOT}/data/raw/era5_hourly_ds/{la:.2f}_{lo:.2f}_*.parquet"))
    h = pd.concat([pd.read_parquet(f, engine="fastparquet") for f in fs]).drop_duplicates("time").set_index("time").sort_index()
    p = h["precipitation"].fillna(0.0)
    c = p.cumsum()
    days = pd.date_range("2017-12-20", "2026-12-01", freq="D")
    cut = days - pd.Timedelta(hours=8)                        # 16:00 on D-1  (D at 00:00 minus 8 h)
    cv = c.reindex(c.index.union(cut)).ffill().reindex(cut).values
    def back(hours):
        t = cut - pd.Timedelta(hours=hours)
        return c.reindex(c.index.union(t)).ffill().reindex(t).fillna(0).values
    r24 = cv - back(24); r72 = cv - back(72); r7 = cv - back(168); r35 = back(168) - back(168 + 28 * 24)
    endD = days + pd.Timedelta(hours=24)                      # end of D (stamp 00:00 of D+1)
    after = c.reindex(c.index.union(endD)).ffill().reindex(endD).values - cv
    rain[(la, lo)] = pd.DataFrame({"date": days.strftime("%Y-%m-%d"), "r24": r24, "r72": r72, "r7": r7, "r35": r35,
                                   "after": after})
ds_cell = {r.ds_pcode: (r.cell_lat, r.cell_lon) for r in cells.itertuples()}
ds_dist = {r.ds_pcode: r.district for r in cells.itertuples()}

# ------------------------------------------------------------------ table
truth = pd.read_csv(f"{ROOT}/data/landslide_events/truth_ds_day.csv.gz")
nbro = pd.read_csv(f"{ROOT}/data/landslide_warnings/nbro_states.csv.gz")
rows = []
for p, g in truth.groupby("ds_pcode"):
    r = rain[ds_cell[p]]
    g = g.merge(r, on="date", how="left"); g["district"] = ds_dist[p]
    rows.append(g)
df = pd.concat(rows, ignore_index=True)
df = df.merge(nbro, on=["date", "ds_pcode"], how="left")
d = pd.to_datetime(df["date"])
doy = d.dt.dayofyear.values
df["sin"] = np.sin(2 * np.pi * doy / 365.25); df["cos"] = np.cos(2 * np.pi * doy / 365.25)
df["month"] = d.dt.month
RAIN = ["r24", "r72", "r7", "r35"]
for k in RAIN + ["after"]: df["l_" + k] = np.log1p(df[k].clip(lower=0))
dists = sorted(df["district"].unique())
for x in dists[1:]: df["dist_" + x] = (df["district"] == x).astype(float)
FEAT = ["l_r24", "l_r72", "l_r7", "l_r35", "sin", "cos"] + ["dist_" + x for x in dists[1:]]
FEAT_PERF = FEAT + ["l_after"]

tr = df[(df.date >= TRAIN[0]) & (df.date <= TRAIN[1]) & (df.label >= 0)].dropna(subset=RAIN)
te = df[(df.date >= TEST[0]) & (df.date <= TEST[1])].dropna(subset=RAIN).copy()

def fit_A(cols):
    sc = StandardScaler().fit(tr[cols]); m = LogisticRegression(C=1.0, max_iter=2000).fit(sc.transform(tr[cols]), tr.label)
    return lambda X: m.predict_proba(sc.transform(X[cols]))[:, 1]
def fit_B(cols):
    m = lgb.LGBMClassifier(n_estimators=200, learning_rate=0.05, num_leaves=15, min_child_samples=50,
                           random_state=SEED, verbose=-1).fit(tr[cols], tr.label)
    return lambda X: m.predict_proba(X[cols])[:, 1]
models = {"A": fit_A(FEAT), "B": fit_B(FEAT)}
te["p_A"] = models["A"](te); te["p_B"] = models["B"](te)
te["p_A_perfect"] = fit_A(FEAT_PERF)(te); te["p_B_perfect"] = fit_B(FEAT_PERF)(te)
clim = tr.groupby(["ds_pcode", "month"]).label.mean().rename("clim").reset_index()
te = te.merge(clim, on=["ds_pcode", "month"], how="left"); te["clim"] = te["clim"].fillna(tr.label.mean())

S = te[(te.label >= 0) & (te.nbro_main >= 0)].copy()            # DS-days whose truth and NBRO state are known
y = S.label.values.astype(int)
days_idx = pd.factorize(S.date)[0]

def auc(score, y):
    o = np.argsort(score, kind="mergesort"); s = score[o]
    r = np.empty(len(s)); i = 0
    while i < len(s):                                          # average ranks for ties
        j = i
        while j + 1 < len(s) and s[j + 1] == s[i]: j += 1
        r[i:j + 1] = (i + j) / 2 + 1; i = j + 1
    ranks = np.empty(len(s)); ranks[o] = r
    npos = y.sum(); nneg = len(y) - npos
    return (ranks[y == 1].sum() - npos * (npos + 1) / 2) / (npos * nneg)

def levels_like_nbro(p, nb):
    """4 levels used exactly as often as NBRO used them on these DS-days (from the chances alone)."""
    n3, n2, n1 = (nb >= 3).sum(), (nb >= 2).sum(), (nb >= 1).sum()
    o = np.argsort(-p, kind="mergesort"); lv = np.zeros(len(p), int)
    lv[o[:n1]] = 1; lv[o[:n2]] = 2; lv[o[:n3]] = 3
    return lv

nb = S.nbro_main.values.astype(int)
res = {"n_scored_ds_days": int(len(S)), "n_incident_ds_days": int(y.sum()),
       "left_out_unknown_truth": int((te.label < 0).sum()), "left_out_unknown_nbro": int(((te.label >= 0) & (te.nbro_main < 0)).sum()),
       "nbro_counts": {k: int((nb >= k).sum()) for k in (1, 2, 3)}}
rng = np.random.default_rng(SEED)
ud = np.unique(days_idx); by_day = [np.where(days_idx == k)[0] for k in ud]
boots = [np.concatenate([by_day[k] for k in rng.integers(0, len(ud), len(ud))]) for _ in range(2000)]

def hit(level_ge1, y):
    return level_ge1[y == 1].mean()

def brier(p, y): return np.mean((p - y) ** 2)

for M in ("A", "B"):
    p = S["p_" + M].values; lv = levels_like_nbro(p, nb); c = S["clim"].values
    point = {"auc_levels_model": auc(lv.astype(float), y), "auc_levels_nbro": auc(nb.astype(float), y),
             "auc_smooth_model_ref": auc(p, y),
             "hit_model": hit(lv >= 1, y), "hit_nbro": hit(nb >= 1, y),
             "share_warned_with_incident_model": float(y[lv >= 1].mean()), "share_warned_with_incident_nbro": float(y[nb >= 1].mean()),
             "brier_skill_vs_calendar": 1 - brier(p, y) / brier(c, y)}
    point["auc_diff"] = point["auc_levels_model"] - point["auc_levels_nbro"]
    point["hit_diff"] = point["hit_model"] - point["hit_nbro"]
    ad, hd = [], []
    for b in boots:
        yb = y[b]
        if yb.sum() == 0: continue
        ad.append(auc(lv[b].astype(float), yb) - auc(nb[b].astype(float), yb))
        hd.append((lv[b] >= 1)[yb == 1].mean() - (nb[b] >= 1)[yb == 1].mean())
    point["auc_diff_95"] = [float(np.percentile(ad, 2.5)), float(np.percentile(ad, 97.5))]
    point["hit_diff_95"] = [float(np.percentile(hd, 2.5)), float(np.percentile(hd, 97.5))]
    point["checks"] = {"enough_events": bool(y.sum() >= 100), "auc_beats_nbro": bool(point["auc_diff_95"][0] > 0),
                       "hit_beats_nbro": bool(point["hit_diff_95"][0] > 0), "beats_calendar": bool(point["brier_skill_vs_calendar"] > 0)}
    point["passed"] = all(point["checks"].values())
    res["model_" + M] = {k: (float(v) if isinstance(v, (np.floating, float)) else v) for k, v in point.items()}

# ---- references (not part of the pass mark)
ref = {}
nbr = S.nbro_ref_0800.values
okr = nbr >= 0
ref["nbro_with_updates_to_0800_auc"] = float(auc(nbr[okr].astype(float), y[okr]))
ref["nbro_with_updates_to_0800_hit"] = float((nbr[okr] >= 1)[y[okr] == 1].mean())
for M in ("A", "B"):
    pp = S[f"p_{M}_perfect"].values; lvp = levels_like_nbro(pp, nb)
    ref[f"model_{M}_perfect_forecast_auc_levels"] = float(auc(lvp.astype(float), y))
    ref[f"model_{M}_perfect_forecast_hit"] = float((lvp >= 1)[y == 1].mean())
# Ditwah: DS with any NBRO-mapped landslide vs highest chance / NBRO level 25-30 Nov 2025
lsp = json.load(open(f"{ROOT}/data/landslide_events/lrip/LSP_12_15_3PM_BJ.geojson"))
hit_ds = {f["properties"]["adm3_pcode"] for f in lsp["features"]}
# adm3_pcode in the LSP layer is the HDX v03 'LKxxxx' code; map through ds_divisions' adm3_srcid
srcid = {r["adm3_srcid"]: r["adm3_pcode"] for r in csv.DictReader(open(f"{ROOT}/config/ds_divisions.csv", encoding="utf-8"))}
hit_ds = {srcid.get(h, h) for h in hit_ds}
W = te[(te.date >= "2025-11-25") & (te.date <= "2025-11-30")]
g = W.groupby("ds_pcode").agg(pA=("p_A", "max"), pB=("p_B", "max"), nb=("nbro_main", "max")).reset_index()
g["y"] = g.ds_pcode.isin(hit_ds).astype(int)
ref["ditwah"] = {"ds_with_mapped_landslides": int(g.y.sum()), "ds_total": int(len(g)),
                 "auc_model_A": float(auc(g.pA.values, g.y.values)), "auc_model_B": float(auc(g.pB.values, g.y.values)),
                 "auc_nbro_main": float(auc(g.nb.clip(lower=0).values.astype(float), g.y.values)),
                 "nbro_unknown_ds": int((g.nb < 0).sum())}
res["reference_only"] = ref
res["part_B"] = "not run: needs Open-Meteo's archive of past forecasts for the test days (next step)"
os.makedirs(f"{ROOT}/reports/experiments", exist_ok=True)
json.dump(res, open(f"{ROOT}/reports/experiments/landslide_area.json", "w"), indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o))
print(json.dumps(res, indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o)))
