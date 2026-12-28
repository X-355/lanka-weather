"""The site's "feels like" against the measured heat index (RULES.md here)."""
import json, sys
from pathlib import Path
import numpy as np, pandas as pd
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "heat_hours"))
from score import heat_index  # noqa: E402

lab = lambda x: np.digitize(x, [27, 32, 41, 54])
m = pd.read_csv(HERE.parent / "heat_hours/data/measured.csv.gz"); m["hi"] = heat_index(m.t, m.td)
s = pd.read_csv(HERE / "data/site.csv.gz"); s["shi"] = heat_index(s.t, s.td)
d = s.merge(m.rename(columns={"t": "mt", "td": "mtd"}), on=["station", "utc"]); d["day"] = d.utc.str[:10]
g = d.groupby(["station", "day"]).agg(n=("hi", "size"), hi=("hi", "max"), feels=("feels", "max"), shi=("shi", "max"), mt=("mt", "max"), t=("t", "max")).reset_index()
g = g[g.n >= 8]
r = {}
for st, z in g.groupby("station"):
    r[st] = dict(days=len(z), measured=z.hi.mean(), site_feels=z.feels.mean(), gap=(z.feels - z.hi).mean(), site_heat_index_gap=(z.shi - z.hi).mean(),
                 temperature_gap=(z.t - z.mt).mean(), lower_label=(lab(z.feels) < lab(z.hi)).mean(), higher_label=(lab(z.feels) > lab(z.hi)).mean(),
                 measured_41=int((z.hi >= 41).sum()), of_those_site_41=int(((z.hi >= 41) & (z.feels >= 41)).sum()), site_41=int((z.feels >= 41).sum()))
a = pd.DataFrame(r).T; al = a[["gap", "site_heat_index_gap", "temperature_gap", "lower_label", "higher_label"]].mean().to_dict()
al["act"] = bool(al["gap"] <= -2 or al["lower_label"] >= 1 / 3)
out = {"stations": {k: {x: round(float(y), 2) for x, y in v.items()} for k, v in r.items()}, "all": {k: v if isinstance(v, bool) else round(v, 3) for k, v in al.items()}}
(HERE / "result.json").write_text(json.dumps(out, indent=1)); print(json.dumps(out, indent=1))
