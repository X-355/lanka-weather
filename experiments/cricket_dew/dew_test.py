"""Cricket dew/toss test. Rules: experiments/cricket_dew/RULES.md (fixed before any data).
Run by .github/workflows/experiment_cricket_dew.yml. Writes reports/experiments/cricket_dew.json."""
import io, json, math, random, sys, time, urllib.request, urllib.parse, zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UA = {"User-Agent": "lanka-weather research (+https://github.com/X-355/lanka-weather)"}
ZIPS = {"odi": ["odis_json.zip"], "t20": ["t20s_json.zip", "lpl_json.zip"]}
# Sri Lankan venues: Cricsheet 'city' values -> (lat, lon) for ERA5. Matched on city, then on venue text.
CITIES = {"Colombo": (6.92, 79.87), "Kandy": (7.2805, 80.7228), "Pallekele": (7.2805, 80.7228), "Galle": (6.0279, 80.2168),
          "Dambulla": (7.8573, 80.6513), "Hambantota": (6.3361, 81.0122), "Moratuwa": (6.788, 79.882),
          "Katunayake": (7.17, 79.88)}
VENUE_HINT = {"Premadasa": "Colombo", "Sinhalese": "Colombo", "Colombo": "Colombo", "Pallekele": "Pallekele",
              "Galle": "Galle", "Dambulla": "Dambulla", "Hambantota": "Hambantota", "Mahinda Rajapaksa": "Hambantota",
              "P Sara": "Colombo", "Paikiasothy": "Colombo", "Moratuwa": "Moratuwa", "Kandy": "Kandy"}


def get(url, tries=4):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read()
        except Exception as e:
            print("retry", url, e, file=sys.stderr); time.sleep(10 * (i + 1))
    raise RuntimeError(url)


def matches():
    out = []
    for fmt, files in ZIPS.items():
        for f in files:
            z = zipfile.ZipFile(io.BytesIO(get(f"https://cricsheet.org/downloads/{f}")))
            for n in z.namelist():
                if not n.endswith(".json"): continue
                info = json.loads(z.read(n))["info"]
                city = info.get("city") or ""
                venue = info.get("venue") or ""
                place = city if city in CITIES else next((v for k, v in VENUE_HINT.items() if k in venue), None)
                if not place: continue
                o = info.get("outcome", {})
                winner = o.get("winner")
                if not winner: continue                      # no result, tie, abandoned
                toss = info.get("toss", {})
                tw, dec = toss.get("winner"), toss.get("decision")
                teams = info.get("teams", [])
                if not (tw and dec and len(teams) == 2): continue
                bat1 = tw if dec == "bat" else next(t for t in teams if t != tw)
                out.append({"fmt": fmt, "src": f, "date": info["dates"][0], "place": place, "venue": venue,
                            "winner": winner, "toss_winner": tw, "chase_won": winner != bat1, "toss_won": winner == tw})
    return out


def dew_by_day(places, start, end):
    res = {}
    for p in places:
        la, lo = CITIES[p]
        q = urllib.parse.urlencode(dict(latitude=la, longitude=lo, start_date=start, end_date=end, timezone="Asia/Colombo",
                                        hourly="temperature_2m,dew_point_2m,wind_speed_10m"))
        h = json.loads(get("https://archive-api.open-meteo.com/v1/archive?" + q))["hourly"]
        day = defaultdict(list)
        for t, T, D, W in zip(h["time"], h["temperature_2m"], h["dew_point_2m"], h["wind_speed_10m"]):
            if 19 <= int(t[11:13]) <= 22 and None not in (T, D, W):
                day[t[:10]].append((T - D, W))
        res[p] = {d: (min(s for s, _ in v) <= 2.0 and sum(w for _, w in v) / len(v) < 10) for d, v in day.items() if v}
    return res


def boot_diff(a, b, n=10000, seed=1):
    rnd = random.Random(seed); d = []
    for _ in range(n):
        x = [rnd.choice(a) for _ in a]; y = [rnd.choice(b) for _ in b]
        d.append(sum(x) / len(x) - sum(y) / len(y))
    d.sort()
    return round(sum(a) / len(a) - sum(b) / len(b), 3), round(d[int(0.025 * n)], 3), round(d[int(0.975 * n)], 3)


def wilson(k, n, z=1.96):
    p = k / n; c = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    m = (p + z * z / (2 * n)) / (1 + z * z / n)
    return round(p, 3), round(m - c, 3), round(m + c, 3)


def main():
    ms = matches()
    ms = list({(m["date"], m["venue"], m["winner"]): m for m in ms}.values())   # a match in two zips counts once
    start = min(m["date"] for m in ms); end = max(m["date"] for m in ms)
    dew = dew_by_day(sorted({m["place"] for m in ms}), start, end)
    for m in ms:
        m["dew"] = dew.get(m["place"], {}).get(m["date"])
    rep = {"rules": "experiments/cricket_dew/RULES.md", "matches": len(ms), "period": [start, end], "tests": {}}
    for fmt in ("t20", "odi"):
        g = [m for m in ms if m["fmt"] == fmt and m["dew"] is not None]
        a = [m["chase_won"] for m in g if m["dew"]]; b = [m["chase_won"] for m in g if not m["dew"]]
        r = {"dew_evenings": len(a), "other_evenings": len(b),
             "chase_win_dew": round(sum(a) / len(a), 3) if a else None, "chase_win_other": round(sum(b) / len(b), 3) if b else None}
        if len(a) >= 30 and len(b) >= 30:
            est, lo, hi = boot_diff(a, b); r["difference"] = {"est": est, "lo": lo, "hi": hi}
            r["verdict"] = "supports the belief" if lo > 0 else "against the belief" if hi < 0 else "no clear difference"
        else:
            r["verdict"] = "not enough data"
        rep["tests"]["dew_" + fmt] = r
    k = sum(m["toss_won"] for m in ms); p, lo, hi = wilson(k, len(ms))
    rep["tests"]["toss"] = {"n": len(ms), "toss_winner_won": p, "lo": lo, "hi": hi,
                            "verdict": "toss helped" if lo > 0.5 else "toss hurt" if hi < 0.5 else "no clear effect"}
    by = defaultdict(list)
    for m in ms: by[m["place"]].append(m["chase_won"])
    rep["tests"]["chase_win_by_ground"] = {p: {"n": len(v), "chase_won": round(sum(v) / len(v), 3)} for p, v in sorted(by.items())}
    rep["tests"]["by_format_counts"] = {f: sum(m["fmt"] == f for m in ms) for f in ("t20", "odi")}
    out = ROOT / "reports/experiments/cricket_dew.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
