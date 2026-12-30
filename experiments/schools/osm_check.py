"""Schools, sports grounds and stadiums from OpenStreetMap, to check the towns in schools.json and clubs.json.
Used only for comparing: the file goes to a one-day build artifact, never into the repository or onto the site."""
import json, sys, time
from pathlib import Path
import requests
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from lankaweather.gazetteer import OVERPASS

Q = """[out:json][timeout:280];area["ISO3166-1"="LK"][admin_level=2]->.a;
(nwr["amenity"~"^(school|college)$"]["name"](area.a);nwr["leisure"~"^(stadium|sports_centre|pitch|sports_ground)$"]["name"](area.a);
nwr["sport"~"cricket"]["name"](area.a);nwr["club"="sport"]["name"](area.a););out center tags;"""
for url in OVERPASS * 2:
    try:
        r = requests.post(url, data={"data": Q}, timeout=300, headers={"User-Agent": "lanka-weather (github.com/X-355/lanka-weather)"})
        r.raise_for_status(); els = r.json()["elements"]
        if len(els) > 500: break
    except Exception as e:
        print(url, e); time.sleep(10)
else:
    sys.exit("no answer from OpenStreetMap")
out = []
for e in els:
    t = e["tags"]; c = e.get("center", e)
    out.append([t.get("name"), t.get("name:en"), t.get("name:si"), t.get("alt_name"), t.get("official_name"), t.get("amenity") or t.get("leisure") or t.get("club") or "sport",
                t.get("sport"), t.get("addr:city"), c["lat"], c["lon"]])
Path("osm_schools.json").write_text(json.dumps(out, ensure_ascii=False)); print(len(out))
