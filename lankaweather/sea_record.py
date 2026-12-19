"""Live record of the sea card's version 7 "Don't go out" warnings (rules: experiments/sea_fix_v7/RULES.md, Part 2).

Runs inside the daily forecast job. Only between 18:00 and 22:00 Sri Lanka time, from the evening of 20 Dec 2026, it
saves for the 14 coast points the frozen model's chance and decision for tomorrow and the day after. Inputs are live:
Open-Meteo's default-model daily maximum gust (today, tomorrow, the day after) and NOAA's real-time MJO index (ROMI).
Appends one line per issue date to data/sea_record/forecasts.jsonl; a second run the same evening adds nothing.
The model (data/sea_record/model_v7.json) is never refitted.
"""
from __future__ import annotations

import bisect
import json
import logging
import math
import os
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import requests

from .config import ROOT

log = logging.getLogger(__name__)
SLT = ZoneInfo("Asia/Colombo")
DIR = ROOT / "data" / "sea_record"
OUT = DIR / "forecasts.jsonl"
START = date(2026, 12, 20)
COAST = [("Kalpitiya", 8.23, 79.62), ("Chilaw", 7.58, 79.70), ("Negombo", 7.21, 79.74), ("Colombo", 6.93, 79.75),
         ("Beruwala", 6.47, 79.88), ("Galle", 5.95, 80.20), ("Matara", 5.87, 80.55), ("Hambantota", 6.05, 81.15),
         ("Arugam Bay", 6.84, 81.93), ("Batticaloa", 7.72, 81.82), ("Trincomalee", 8.58, 81.33), ("Mullaitivu", 9.27, 80.95),
         ("Point Pedro", 9.87, 80.25), ("Mannar", 8.98, 79.80)]   # as site/assets/island.js
ROMI = "https://psl.noaa.gov/mjo/mjoindex/romi.cpcolr.1x.txt"
UA = {"User-Agent": "Sri Lanka Weather Lab (github.com/X-355/lanka-weather)"}


def qapply(fq, tq, x):
    """Version 2's quantile map (identical to experiments/sea_fix_v7/score_v7.qapply)."""
    if x <= fq[0]: return tq[0]
    if x >= fq[-1]: return tq[-1]
    i = bisect.bisect_right(fq, x) - 1
    while i < 100 and fq[i + 1] == fq[i]: i += 1
    if i >= 100: return tq[-1]
    a, b = fq[i], fq[i + 1]; w = (x - a) / (b - a) if b > a else 0
    return tq[i] + w * (tq[i + 1] - tq[i])


def chance(m, x4, point):
    xs = [(x4[i] - m["mu"][i]) / m["sd"][i] for i in range(4)] + [1.0 if point == q else 0.0 for q in m["points"]]
    z = m["intercept"] + sum(c * v for c, v in zip(m["coef"], xs))
    return 1 / (1 + math.exp(-z))


def season(d: date) -> str: return "SW" if 5 <= d.month <= 9 else "NE"


def mjo_for(issue: date):
    """ROMI for the day before issue; else the latest value up to 3 days older; else None."""
    txt = requests.get(ROMI, headers=UA, timeout=60).text
    vals = {}
    for line in txt.splitlines():
        p = line.split()
        if len(p) >= 7 and p[0].isdigit():
            try: vals[date(int(p[0]), int(p[1]), int(p[2]))] = (float(p[4]), float(p[5]))
            except ValueError: pass
    for k in range(1, 5):
        d = issue - timedelta(days=k)
        if d in vals and abs(vals[d][0]) < 900 and abs(vals[d][1]) < 900: return d, vals[d]
    return None, None


def gusts():
    r = requests.get("https://api.open-meteo.com/v1/forecast", timeout=60, headers=UA, params={
        "latitude": ",".join(str(c[1]) for c in COAST), "longitude": ",".join(str(c[2]) for c in COAST),
        "daily": "wind_gusts_10m_max", "timezone": "Asia/Colombo", "forecast_days": 3})
    r.raise_for_status()
    j = r.json(); j = j if isinstance(j, list) else [j]
    return {name: x["daily"]["wind_gusts_10m_max"] for (name, *_), x in zip(COAST, j)}


def run(now: datetime | None = None) -> bool:
    now = now or datetime.now(SLT)
    issue = now.date()
    dry = os.environ.get("SEA_RECORD_DRY") == "1"   # test the live inputs without saving anything
    if not dry and (issue < START or not (18 <= now.hour < 22)):
        log.info("sea record: outside the saving window (%s)", now.isoformat(timespec="minutes")); return False
    done = set()
    if OUT.exists():
        for line in OUT.read_text().splitlines():
            try: done.add(json.loads(line)["issue_date"])
            except Exception: pass
    if issue.isoformat() in done and not dry:
        log.info("sea record: %s already saved", issue); return False
    M = json.loads((DIR / "model_v7.json").read_text())
    mdate, mjo = mjo_for(issue)
    if mjo is None:
        log.warning("sea record: no MJO value within 4 days of %s; nothing saved", issue); return False
    G = gusts()
    rec = {"issue_date": issue.isoformat(), "saved_at": now.isoformat(timespec="seconds"), "model": "v7 (frozen)",
           "event": os.environ.get("GITHUB_EVENT_NAME", "local"), "mjo_date": mdate.isoformat(), "mjo": list(mjo), "points": {}}
    for name, *_ in COAST:
        g = next(k for k, ps in M["groups"].items() if name in ps)
        today, row = G[name][0], {}
        for L in (1, 2):
            tgt = issue + timedelta(days=L); sea = season(tgt); f = G[name][L]
            if f is None or today is None: row[str(L)] = {"target": tgt.isoformat(), "p": None, "warn": None}; continue
            mm = M["maps"]
            x4 = [qapply(mm[f"d{L}"][name]["f"], mm[f"d{L}"][name]["t"], f), qapply(mm["today"][name]["f"], mm["today"][name]["t"], today),
                  mjo[0], mjo[1]]
            p = chance(M["models"][sea][g][str(L)], x4, name)
            row[str(L)] = {"target": tgt.isoformat(), "gust": f, "p": round(p, 4), "warn": p >= M["thresholds"][sea][g]}
        row["gust_today"] = today
        rec["points"][name] = row
    if dry:
        print(json.dumps({k: rec[k] for k in ("issue_date", "mjo_date", "mjo")}),
              {n: (r["1"].get("gust"), r["1"]["p"], r["1"]["warn"]) for n, r in rec["points"].items()})
        return False
    with OUT.open("a") as fh: fh.write(json.dumps(rec, separators=(",", ":")) + "\n")
    log.info("sea record: saved %s (MJO %s), %d points", issue, mdate, len(rec["points"]))
    return True


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run()
