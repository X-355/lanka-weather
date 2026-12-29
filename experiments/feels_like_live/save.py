"""Saves what a visitor gets: the site's number and the newest airport reading in the site's feed (RULES.md). No scoring."""
import csv, json, subprocess, sys, time, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "data" / "live.csv"
S = json.loads((HERE.parent / "heat_hours/data/stations.json").read_text())
FEED = "https://lankaweather-metar.chillfrog777.workers.dev/"
UA = {"User-Agent": "Mozilla/5.0 (Sri Lanka Weather Lab; github.com/X-355/lanka-weather)"}
COLS = ["saved_utc", "station", "t", "td", "obs_utc", "obs_t", "obs_td", "site_t_at_obs", "site_td_at_obs"]
now = lambda: datetime.now(timezone.utc)


def get(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            print("retry", i + 1, str(e)[:100]); time.sleep(8)
    return None


def at(h, key, when):
    """The site's hourly value at a time, straight line between the hours."""
    i = when.hour + when.minute / 60; a = int(i); v = h[key]
    b = min(a + 1, len(v) - 1)
    return None if v[a] is None or v[b] is None else round(v[a] + (v[b] - v[a]) * (i - a), 2)


def sample():
    ids = list(S)
    q = urllib.parse.urlencode(dict(latitude=",".join(str(S[k]["lat"]) for k in ids), longitude=",".join(str(S[k]["lon"]) for k in ids),
                                    current="temperature_2m,dew_point_2m", hourly="temperature_2m,dew_point_2m", forecast_days=1, timezone="GMT"))
    f, m, t = get("https://api.open-meteo.com/v1/forecast?" + q), get(FEED), now()
    if not f:
        print("no forecast, nothing saved"); return
    if not m:
        print("airport feed not reached: saved without readings")
    rep = {}
    for r in (m or {}).get("reports", []):
        if r.get("temp") is not None and r.get("dewp") is not None and (r["id"] not in rep or r["obsTime"] > rep[r["id"]]["obsTime"]):
            rep[r["id"]] = r
    rows = []
    for k, x in zip(ids, f):
        c, r = x["current"], rep.get(k); row = [t.strftime("%Y-%m-%dT%H:%M"), k, c["temperature_2m"], c["dew_point_2m"], "", "", "", "", ""]
        if r:
            o = datetime.fromtimestamp(r["obsTime"], timezone.utc)
            if o.date() == t.date() and t - o < timedelta(hours=2):
                row[4:] = [o.strftime("%Y-%m-%dT%H:%M"), r["temp"], r["dewp"], at(x["hourly"], "temperature_2m", o), at(x["hourly"], "dew_point_2m", o)]
        rows.append(row)
    OUT.parent.mkdir(exist_ok=True); new = not OUT.exists()
    with open(OUT, "a", newline="") as z:
        w = csv.writer(z)
        if new: w.writerow(COLS)
        w.writerows(rows)
    print(t.strftime("%H:%M"), "saved", len(rows), "rows,", sum(bool(r[4]) for r in rows), "with a fresh reading", flush=True)


def push():
    for c in (["git", "add", "experiments/feels_like_live/data"], ["git", "commit", "-qm", "feels like live test: saves " + now().strftime("%Y-%m-%d %H:%M UTC")]):
        if subprocess.run(c).returncode: return
    for _ in range(5):
        if subprocess.run("git pull --rebase -q && git push -q", shell=True).returncode == 0: return
        time.sleep(7)


def in_day(t):   # 08:00 to 18:00 Sri Lanka time, 29 December to 20 January
    s = t + timedelta(minutes=330)
    return "2026-12-29" <= s.strftime("%Y-%m-%d") <= "2027-01-20" and 8 <= s.hour < 18


if __name__ == "__main__":
    end, n = now() + timedelta(minutes=float(sys.argv[1]) if len(sys.argv) > 1 else 0), 0
    while True:
        if in_day(now()):
            sample(); n += 1
            if n == 1 or n % 4 == 0: push()
        t = now(); s = t + timedelta(minutes=330)
        nxt = t.replace(second=0, microsecond=0) + timedelta(minutes=(20 - t.minute) % 30 or 30)   # minutes 20 and 50
        if nxt > end or s.hour >= 18 or s.hour < 6: break   # night starts have nothing to do
        time.sleep(max(1, (nxt - t).total_seconds()))
    push(); print("done,", n, "samples")
