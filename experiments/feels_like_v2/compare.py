"""Which "feels like" to show: apparent temperature (now) or the heat index (RULES.md here)."""
import json, sys
from pathlib import Path
import numpy as np, pandas as pd
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "heat_hours"))
from score import heat_index  # noqa: E402

lab = lambda x: np.digitize(x, [27, 32, 41, 54])
m = pd.read_csv(HERE.parent / "heat_hours/data/measured.csv.gz"); m["hi"] = heat_index(m.t, m.td)
s = pd.read_csv(HERE / "data/site.csv.gz"); s["new"] = heat_index(s.t, s.td); s = s.rename(columns={"feels": "now"})
d = s[["station", "utc", "now", "new", "t"]].merge(m[["station", "utc", "hi", "t"]].rename(columns={"t": "mt"}), on=["station", "utc"])
d["h"] = d.utc.str[11:13].astype(int); d["day"] = d.h.between(3, 12)          # 08:30 to 17:30 Sri Lanka time
d["date"] = (pd.to_datetime(d.utc) + pd.Timedelta(minutes=330)).dt.date
even = lambda x: float(x.groupby(level=0).mean().mean())                      # each airport counts the same
out = {"hours": len(d)}
for part, z in (("day", d[d.day]), ("night", d[~d.day])):
    z = z.set_index("station")
    out[part] = {k: dict(error=round(even((z[k] - z.hi).abs()), 2), bias=round(even(z[k] - z.hi), 2)) for k in ("now", "new")}
    out[part]["air_temperature_bias"] = round(even(z.t - z.mt), 2)
g = d[d.day].groupby(["station", "date"]).agg(n=("hi", "size"), hi=("hi", "max"), now=("now", "max"), new=("new", "max")).reset_index()
g = g[g.n >= 8].set_index("station")
out["days"] = len(g)
out["lower_label_share"] = {k: round(even(pd.Series((lab(g[k]) < lab(g.hi)).astype(float), g.index)), 3) for k in ("now", "new")}
out["higher_label_share"] = {k: round(even(pd.Series((lab(g[k]) > lab(g.hi)).astype(float), g.index)), 3) for k in ("now", "new")}
out["day_highest_gap"] = {k: round(even(g[k] - g.hi), 2) for k in ("now", "new")}
out["checks"] = {"night": bool(out["night"]["new"]["error"] <= out["night"]["now"]["error"] - .5),
                 "day": bool(out["day"]["new"]["error"] <= out["day"]["now"]["error"] + .5),
                 "safety": bool(out["lower_label_share"]["new"] <= out["lower_label_share"]["now"] + .02)}
out["change"] = all(out["checks"].values())
rows = []
for h, z in d.groupby("h"):
    z = z.set_index("station"); r = {"sl": f"{(h * 60 + 330) // 60 % 24:02d}:30"}
    for k in ("now", "new"):
        w = z[z[k] >= 27]
        r[k] = dict(gap=round(even(z.hi - z[k]), 1), measured_higher=round(even((z.hi > z[k]).astype(float)), 2), measured_higher_when_27=round(even((w.hi > w[k]).astype(float)), 2) if len(w) else None)
    rows.append(r)
out["by_hour"] = rows
(HERE / "result.json").write_text(json.dumps(out, indent=1))
print(json.dumps({k: v for k, v in out.items() if k != "by_hour"}, indent=1))
for r in rows: print(r)
