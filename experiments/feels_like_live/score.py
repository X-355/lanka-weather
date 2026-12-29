"""Scores the live test ONCE, after 20 January 2027 (RULES.md). Written before the first save."""
import csv, io, json, sys, time, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
import numpy as np, pandas as pd
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "heat_hours"))
from score import heat_index  # noqa: E402
if datetime.now(timezone.utc) < datetime(2027, 1, 20, 13, 30, tzinfo=timezone.utc) and "--dry" not in sys.argv:
    raise SystemExit("Not before 20 January 2027, 19:00 Sri Lanka time.")
lab = lambda x: np.digitize(x, [27, 32, 41, 54])


def truth(st):
    f = HERE / "data" / f"truth_{st}.csv"
    if not f.exists():
        q = [("station", st), ("data", "tmpc"), ("data", "dwpc"), ("year1", 2026), ("month1", 12), ("day1", 29), ("year2", 2027), ("month2", 1), ("day2", 21),
             ("tz", "Etc/UTC"), ("format", "onlycomma"), ("missing", "M"), ("trace", "T"), ("direct", "no"), ("report_type", 3), ("report_type", 4)]
        f.write_text(urllib.request.urlopen("https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?" + urllib.parse.urlencode(q), timeout=60).read().decode()); time.sleep(4)
    d = pd.read_csv(f); d["obs"] = pd.to_datetime(d.valid); d = d.assign(T=pd.to_numeric(d.tmpc, errors="coerce"), D=pd.to_numeric(d.dwpc, errors="coerce")).dropna(subset=["T", "D"])
    d = d[d["T"].between(5, 48) & d.D.between(-10, 33) & (d.D <= d["T"] + .5)]
    return d.assign(hi=heat_index(d["T"], d.D))[["obs", "hi"]].sort_values("obs").drop_duplicates("obs")


def fix(d, a, b):
    t = d.t + a.fillna(0); td = np.minimum(d.td + b.fillna(0), t)
    return heat_index(t, td)


def evaluate(d, tr):
    """d: saved rows; tr: {station: truth}. Returns the marks for every condition."""
    d = d.copy(); d["at"] = pd.to_datetime(d.saved_utc); d["day"] = (d["at"] + pd.Timedelta(minutes=330)).dt.date
    d = d.drop_duplicates(["station", "saved_utc"])
    d["a"], d["b"] = d.obs_t - d.site_t_at_obs, d.obs_td - d.site_td_at_obs
    d["now"], d["new"] = heat_index(d.t, d.td), fix(d, d.a, d.b)
    p = []
    for st, z in d.groupby("station"):
        p.append(pd.merge_asof(z.sort_values("at"), tr[st], left_on="at", right_on="obs", direction="forward", allow_exact_matches=False, tolerance=pd.Timedelta(minutes=60)))
    d = pd.concat(p, ignore_index=True).dropna(subset=["hi"])
    n = d.groupby("station").size(); keep = sorted(n[n >= 60].index); x = d[d.station.isin(keep)]
    days = sorted(x.day.unique()); out = {"saves_marked": n.to_dict(), "airports": keep, "days": len(days), "with_reading": round(float(x.a.notna().mean()), 3)}
    if len(keep) < 3 or len(days) < 15:
        return {**out, "result": "not enough data"}
    err = {k: (x[k] - x.hi).abs() for k in ("now", "new")}; by = lambda s: s.groupby(x.station).mean()
    e = {k: by(v) for k, v in err.items()}
    tab = {k: (x.assign(v=v).pivot_table(index="day", columns="station", values="v", aggfunc=["sum", "count"]).reindex(days).fillna(0)) for k, v in err.items()}
    r = np.random.default_rng(20261229); pick = r.integers(0, len(days), (2000, len(days))); mean = lambda t: (t["sum"].values[pick].sum(1) / np.maximum(t["count"].values[pick].sum(1), 1)).mean(1)
    out |= {"error": {k: round(float(v.mean()), 2) for k, v in e.items()}, "error_by_airport": {k: v.round(2).to_dict() for k, v in e.items()},
            "bias": {k: round(float(by(x[k] - x.hi).mean()), 2) for k in ("now", "new")},
            "better_in_redraws": round(float((mean(tab["new"]) < mean(tab["now"])).mean()), 3),
            "lower_label": {k: round(float(by(pd.Series((lab(x[k]) < lab(x.hi)).astype(float), x.index)).mean()), 3) if x.index.is_unique else None for k in ("now", "new")}}
    c = d[d.station.isin(["VCBI", "VCCC"])]; o = c[["saved_utc", "station", "a", "b"]].copy(); o["station"] = o.station.map({"VCBI": "VCCC", "VCCC": "VCBI"})
    c = c.merge(o, on=["saved_utc", "station"], suffixes=("", "_far")).dropna(subset=["a_far", "b_far"]); c["far"] = fix(c, c.a_far, c.b_far)
    far = {k: round(float((c[k] - c.hi).abs().groupby(c.station).mean().mean()), 2) for k in ("now", "far")}; out["from_the_other_airport"] = {**far, "saves": len(c)}
    out["checks"] = {"better": bool(e["new"].mean() <= e["now"].mean() - .5 and out["better_in_redraws"] >= .95), "nowhere_worse": bool((e["new"] - e["now"]).max() <= .2),
                     "not_lopsided": bool(abs(by(x.new - x.hi).mean()) <= 1), "safety": bool(out["lower_label"]["new"] <= out["lower_label"]["now"]), "away": bool(len(c) and far["far"] <= far["now"])}
    out["result"] = "passed" if all(out["checks"].values()) else "did not pass"
    return out


if __name__ == "__main__":
    d = pd.read_csv(HERE / "data/live.csv")
    out = evaluate(d, {st: truth(st) for st in d.station.unique()})
    (HERE / "result.json").write_text(json.dumps(out, indent=1)); print(json.dumps(out, indent=1))
