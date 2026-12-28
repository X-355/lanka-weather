"""Heat by the hour, scoring (rules: RULES.md here, fixed first). Written before the data was looked at.

Details the rules leave open, settled here before any result: levels use whole degrees (half rounds up); a time's
forecast maximum uses all of its hours, its measured maximum the hours that were measured; the trigger is compared with
the corrected forecast before rounding; an hour's forecast needs all three models; the station minimum of 150 days is
counted for each of the two times.
"""
import json, math
from pathlib import Path
import numpy as np, pandas as pd

HERE = Path(__file__).resolve().parent
TIMES = {"school": (range(2, 9), 6), "practice": (range(9, 13), 3)}   # UTC hours; fewest measured hours
RED, ORANGE, SEED, B = 39, 32, 20261228, 2000


def heat_index(t, td):
    """US National Weather Service heat index, deg C, from air temperature and dew point (deg C)."""
    t, td = np.asarray(t, float), np.asarray(td, float)
    e = lambda x: np.exp(17.625 * x / (243.04 + x))
    rh = np.clip(100 * e(td) / e(t), 0, 100)
    f = t * 9 / 5 + 32
    simple = 0.5 * (f + 61 + (f - 68) * 1.2 + rh * 0.094)
    h = (-42.379 + 2.04901523 * f + 10.14333127 * rh - .22475541 * f * rh - .00683783 * f * f - .05481717 * rh * rh
         + .00122874 * f * f * rh + .00085282 * f * rh * rh - .00000199 * f * f * rh * rh)
    with np.errstate(invalid="ignore"):
        h = np.where((rh < 13) & (f >= 80) & (f <= 112), h - (13 - rh) / 4 * np.sqrt(np.clip(17 - np.abs(f - 95), 0, None) / 17), h)
        h = np.where((rh > 85) & (f >= 80) & (f <= 87), h + (rh - 85) / 10 * (87 - f) / 5, h)
        out = np.where((simple + f) / 2 >= 80, h, (simple + f) / 2)
    return (out - 32) * 5 / 9


rnd = lambda x: np.floor(np.asarray(x, float) + 0.5)
colour = lambda x: np.where(rnd(x) >= RED, 2, np.where(rnd(x) >= ORANGE, 1, 0))


def main():
    m = pd.read_csv(HERE / "data/measured.csv.gz"); f = pd.read_csv(HERE / "data/forecast.csv.gz")
    m["obs"] = heat_index(m.t, m.td)
    f["ft"], f["ftd"] = f[["ecmwf_t", "gfs_t", "icon_t"]].mean(axis=1, skipna=False), f[["ecmwf_td", "gfs_td", "icon_td"]].mean(axis=1, skipna=False)
    f = f.dropna(subset=["ft", "ftd"]); f["raw"] = heat_index(f.ft, f.ftd)
    d = f[["station", "utc", "raw"]].merge(m[["station", "utc", "obs"]], on=["station", "utc"], how="left")
    t = pd.to_datetime(d.utc); d["day"], d["h"] = t.dt.strftime("%Y-%m-%d"), t.dt.hour   # these UTC hours fall on the same Sri Lanka day
    y = m.copy(); yt = pd.to_datetime(y.utc) + pd.Timedelta(days=1); y["utc"] = yt.dt.strftime("%Y-%m-%dT%H:00")
    d = d.merge(y[["station", "utc", "obs"]].rename(columns={"obs": "yday"}), on=["station", "utc"], how="left")
    d = d[d.h.between(2, 12)]; d["tune"] = d.day <= "2025-12-31"
    res = {"rules": "experiments/heat_hours/RULES.md", "forecast_from": d.day.min(), "test": ["2026-01-01", d.day.max()], "times": {}}
    # correction by hour from the other stations' tuning days
    e = d[d.tune & d.obs.notna()].assign(err=lambda x: x.raw - x.obs)
    d["fc"] = d.raw
    for st in d.station.unique():
        c = e[e.station != st].groupby("h").err.mean(); k = d.station == st
        d.loc[k, "fc"] = d.raw[k] - d.h[k].map(c)
    rng = np.random.default_rng(SEED)
    for name, (hours, need) in TIMES.items():
        x = d[d.h.isin(hours)]
        g = x.groupby(["station", "day", "tune"]).agg(fmax=("fc", "max"), rmax=("raw", "max"), nf=("fc", "size"), omax=("obs", "max"), no=("obs", "count")).reset_index()
        g = g[(g.nf == len(hours)) & (g.no >= need)]; g["red"] = rnd(g.omax) >= RED
        test = g[~g.tune]; n = test.groupby("station").size(); keep = sorted(n[n >= 150].index)
        r = {"days_per_station": n.to_dict(), "stations_used": keep}; res["times"][name] = r
        if len(keep) < 3:
            r["verdict"] = "not enough measured data"; continue
        tr = g[g.tune & g.red]; r["tuning_red_days"] = len(tr)
        trig = max((q for q in range(20, 60) if len(tr) and (tr.fmax >= q).mean() >= .85), default=None)
        r["trigger"] = trig; test = test[test.station.isin(keep)].copy()
        if trig is None:
            r["verdict"] = "too few hot days"; continue
        test["call"] = test.fmax >= trig
        hx = x[~x.tune & x.station.isin(keep) & x.obs.notna()].merge(test[["station", "day"]], on=["station", "day"])
        hx["ok"] = colour(hx.fc) == colour(hx.obs)
        mode = x[x.tune & x.obs.notna()].assign(c=lambda z: colour(z.obs)).groupby(["station", "h"]).c.agg(lambda s: s.mode().iloc[0]).rename("mode")
        hx = hx.join(mode, on=["station", "h"]); hx["mok"] = hx["mode"].fillna(1) == colour(hx.obs)
        p = hx[hx.yday.notna()].assign(a=lambda z: (z.fc - z.obs).abs(), b=lambda z: (z.yday - z.obs).abs())
        days = np.array(sorted(test.day.unique())); ix = lambda s: s.reindex(days).fillna(0).to_numpy()
        H, R = ix((test.call & test.red).groupby(test.day).sum()), ix(test.red.groupby(test.day).sum())
        D, N = ix((p.b - p.a).groupby(p.day).sum()), ix(p.groupby("day").size())
        s = rng.integers(0, len(days), (B, len(days))); q = lambda v: [round(float(z), 3) for z in np.nanpercentile(v, [2.5, 97.5])]
        with np.errstate(invalid="ignore", divide="ignore"):
            hr, sk = H[s].sum(1) / R[s].sum(1), D[s].sum(1) / N[s].sum(1)
        hit, fa = (test.call & test.red).sum(), (test.call & ~test.red).sum(); red = int(test.red.sum())
        r.update(station_days=len(test), red_days=red, calls=int(test.call.sum()), caught=int(hit), false_alarms=int(fa),
                 hit_rate=round(hit / red, 3) if red else None, hit_95=q(hr) if red else None, false_alarm_share=round(fa / max(1, hit + fa), 3),
                 mae=round(p.a.mean(), 2), mae_yesterday=round(p.b.mean(), 2), better_by_95=q(sk), mae_all_hours=round((hx.fc - hx.obs).abs().mean(), 2),
                 mae_raw=round((hx.raw - hx.obs).abs().mean(), 2), bias=round((hx.fc - hx.obs).mean(), 2), colour_right=round(hx.ok.mean(), 3), colour_usual=round(hx.mok.mean(), 3))
        r["marks"] = {"catches": bool(red and r["hit_rate"] >= .8 and r["hit_95"][0] >= .7), "not_crying_wolf": r["false_alarm_share"] <= .4,
                      "better_than_yesterday": bool(r["better_by_95"][0] > 0 and r["mae"] <= 2), "right_colour": bool(hx.ok.mean() >= .7 and hx.ok.mean() > hx.mok.mean())}
        r["verdict"] = "too few hot days" if red < 30 else "passed" if all(r["marks"].values()) else "did not pass"
        # reported, deciding nothing
        r["by_station"] = {st: dict(days=len(z), red=int(z.red.sum()), caught=int((z.red & z.call).sum()), false_alarms=int((z.call & ~z.red).sum()),
                           mae=round((hx[hx.station == st].fc - hx[hx.station == st].obs).abs().mean(), 2), bias=round((hx[hx.station == st].fc - hx[hx.station == st].obs).mean(), 2),
                           colour_right=round(hx[hx.station == st].ok.mean(), 3)) for st, z in test.groupby("station")}
        z = test[test.day.between("2026-03-01", "2026-05-31")]; hz = hx[hx.day.between("2026-03-01", "2026-05-31")]
        r["march_may"] = dict(days=len(z), red=int(z.red.sum()), caught=int((z.red & z.call).sum()), false_alarms=int((z.call & ~z.red).sum()), colour_right=round(hz.ok.mean(), 3))
        full = hx.groupby(["station", "day"]).filter(lambda a: len(a) == len(hours)).groupby(["station", "day"])
        r["hottest_hour_within_1"] = round(float(np.mean([abs(a.h.loc[a.fc.idxmax()] - a.h.loc[a.obs.idxmax()]) <= 1 for _, a in full])), 3)
        r["coolest_hour_within_1"] = round(float(np.mean([abs(a.h.loc[a.fc.idxmin()] - a.h.loc[a.obs.idxmin()]) <= 1 for _, a in full])), 3)
        r["measured_46_or_more"] = [dict(station=a.station, day=a.day, measured=int(rnd(a.omax)), forecast=round(a.fmax, 1), called=bool(a.call)) for a in test[rnd(test.omax) >= 46].itertuples()]
        r["colour_table_measured_by_forecast"] = pd.crosstab(colour(hx.obs), colour(hx.fc)).reindex(index=[0, 1, 2], columns=[0, 1, 2], fill_value=0).values.tolist()
    out = json.dumps(res, indent=1, default=lambda o: o.item())   # numpy numbers to plain ones
    (HERE / "result.json").write_text(out); print(out)


if __name__ == "__main__":
    main()
