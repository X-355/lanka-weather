"""Save tonight's time-of-day and rain-during-play chances for tomorrow (rules: experiments/blocks_record/RULES.md).

The same numbers the site's cards show: the share of ECMWF's 51 ensemble runs with >= 1 mm in a window, and the runs'
mean amount. 25 district points x 4 blocks, 6 international grounds x the day-game window (10:00-17:30).
Appends one line per issue date to data/blocks_record/forecasts.jsonl; a second run the same evening adds nothing.
"""
from __future__ import annotations

import json
import logging
import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import requests

from .config import ROOT, towns

log = logging.getLogger(__name__)
OUT = ROOT / "data" / "blocks_record" / "forecasts.jsonl"
ENS = "https://ensemble-api.open-meteo.com/v1/ensemble"
TZ = ZoneInfo("Asia/Colombo")
BLOCKS = {"morning": (6, 12), "afternoon": (12, 18), "evening": (18, 24), "overnight": (24, 30)}
PLAY = {"day": (10, 17.5)}
GROUNDS = [("R. Premadasa Stadium", 6.9397, 79.8716), ("SSC Ground", 6.9051, 79.8691), ("Pallekele", 7.2805, 80.7228),
           ("Galle International Stadium", 6.0279, 80.2168), ("Rangiri Dambulla", 7.8573, 80.6513),
           ("Mahinda Rajapaksa Stadium", 6.3361, 81.0122)]   # as site/assets/cricket.js


def _ensemble(points):
    r = requests.get(ENS, params={"latitude": ",".join(str(p[1]) for p in points), "longitude": ",".join(str(p[2]) for p in points),
                                  "timezone": "Asia/Colombo", "forecast_days": 3, "models": "ecmwf_ifs025", "hourly": "precipitation"},
                     timeout=120, headers={"User-Agent": "Sri Lanka Weather Lab (github.com/X-355/lanka-weather)"})
    r.raise_for_status()
    j = r.json()
    return j if isinstance(j, list) else [j]


def _window(h, day, a, b):
    """Chance (share of runs >= 1 mm) and mean mm for hours ending after a and up to the one covering b (local)."""
    t0 = datetime.fromisoformat(day + "T00:00")
    idx = [i for i, t in enumerate(h["time"]) if a < (datetime.fromisoformat(t) - t0).total_seconds() / 3600 and
           (datetime.fromisoformat(t) - t0).total_seconds() / 3600 - 1 < b]
    members = [k for k in h if k.startswith("precipitation")]
    if not idx or not members: return None
    sums = [sum((h[m][i] or 0) for i in idx) for m in members if all(h[m][i] is not None for i in idx)]
    if len(sums) < 40: return None
    return {"p": round(sum(s >= 1 for s in sums) / len(sums), 3), "mm": round(sum(sums) / len(sums), 2), "n": len(sums)}


def run() -> bool:
    now = datetime.now(TZ)
    if not 18 <= now.hour < 22:   # only the evening slot is saved (a late GitHub timer must not take a date's place)
        log.info("blocks record: %s is outside 18:00-22:00; nothing saved", now.strftime("%H:%M")); return False
    target = (now + timedelta(days=1)).strftime("%Y-%m-%d")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    done = set()
    if OUT.exists():
        for line in OUT.read_text().splitlines():
            try: done.add(json.loads(line)["target_date"])
            except Exception: pass
    if target in done:
        log.info("blocks record: %s already saved", target); return False
    slot = "evening"
    pts = [(t.key, t.lat, t.lon) for t in towns()]
    rec = {"target_date": target, "saved_at": now.isoformat(timespec="seconds"), "slot": slot,
           "event": os.environ.get("GITHUB_EVENT_NAME", "local"), "model": "ecmwf_ifs025 (51 runs)", "towns": {}, "grounds": {}}
    for (key, *_), j in zip(pts, _ensemble(pts)):
        rec["towns"][key] = {name: _window(j["hourly"], target, a, b) for name, (a, b) in BLOCKS.items()}
    for (name, *_), j in zip(GROUNDS, _ensemble(GROUNDS)):
        rec["grounds"][name] = {fmt: _window(j["hourly"], target, a, b) for fmt, (a, b) in PLAY.items()}
    with OUT.open("a") as f: f.write(json.dumps(rec, separators=(",", ":")) + "\n")
    log.info("blocks record: saved %s (%s), %d towns, %d grounds", target, slot, len(rec["towns"]), len(rec["grounds"]))
    return True


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run()
