"""Place finder: postal towns (config/gazetteer.csv) + OpenStreetMap villages (config/osm_places.csv).

OpenStreetMap is refreshed monthly through the Overpass API. Every place is assigned to a district by
point-in-polygon against config/districts.geojson; places outside Sri Lanka (the query box clips a bit of
India) are dropped, and an OSM place is skipped when a postal place with the same name lies within 3 km.
OSM data © OpenStreetMap contributors, ODbL.
"""
from __future__ import annotations

import json
import logging
import math
import re

import pandas as pd
import requests

from .config import ROOT

log = logging.getLogger(__name__)

OVERPASS = [  # busy public servers; try in turn
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
QUERY = """[out:json][timeout:240][bbox:5.85,79.45,9.9,81.95];
node[place~"^(city|town|suburb|village|hamlet|neighbourhood)$"][name];
out body;"""
OSM_CSV = ROOT / "config" / "osm_places.csv"
POSTAL_CSV = ROOT / "config" / "gazetteer.csv"
DISTRICTS = ROOT / "config" / "districts.geojson"
DS_GEOJSON = ROOT / "config" / "ds_divisions.geojson"
KEEP_DISTRICT = {("Dolosbage", "kandy")}   # its schools are in Kandy District (Ministry of Education)


def _shapes():
    from shapely.geometry import shape
    g = json.loads(DISTRICTS.read_text())
    return {f["properties"]["district"]: shape(f["geometry"]) for f in g["features"]}


def district_of(shapes, lat: float, lon: float, coast_km: float = 2.0) -> str | None:
    """District containing the point; for points just off the coast (within coast_km) the nearest one."""
    from shapely.geometry import Point
    p = Point(lon, lat)
    for k, s in shapes.items():
        if s.contains(p):
            return k
    k = min(shapes, key=lambda k: shapes[k].distance(p))
    return k if shapes[k].distance(p) * 111 <= coast_km else None


def norm(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", name.lower())


FIXES_CSV = ROOT / "config" / "name_fixes.csv"
FIELDS = {"name": 0, "si": 1, "ta": 2, "district": 3, "lat": 5, "lon": 6}
# The official list cuts Sinhala names at a fixed length, often in the middle of the last word.
CUT = [("east", "නැගෙනහිර"), ("west", "බටහිර"), ("north", "උතුර"), ("south", "දකුණ"), ("centre", "මධ්‍යම"),
       ("center", "මධ්‍යම"), ("central", "මධ්‍යම"), ("town", "නගරය"), ("colony", "ජනපදය")]


def _finish(name: str, raw: str) -> str:
    """Complete a direction word that was cut off at the end of a Sinhala name (only when the English has it too)."""
    si = re.sub("(?<!\u0dca)\u200d", "", raw)   # joiners that join nothing
    words = si.split(" ")
    if len(words) < 2 or len(raw.encode()) < 43:
        return si
    last, has = words[-1], set(re.findall(r"[a-z]+", name.lower()))
    fits = {full for en, full in CUT if en in has and 2 <= len(last) < len(full) and full.startswith(last)}
    return " ".join(words[:-1] + [fits.pop()]) if len(fits) == 1 else si


def tidy(items: list[list]) -> list[list]:
    """Correct known mistakes in the source lists (config/name_fixes.csv). A row there works only while the source
    still has the old value, so a mistake corrected at the source is never "corrected" twice."""
    fixes = {}
    if FIXES_CSV.exists():
        for f in pd.read_csv(FIXES_CSV, dtype=str, keep_default_na=False).itertuples():
            fixes.setdefault((f.list, f.district, f.name), []).append(f)
    for it in items:
        src = it[7] if len(it) > 7 else "p"
        if src == "g":
            it[1] = _finish(it[0], it[1])
        for f in fixes.get((src, it[3], it[0]), []):
            i = FIELDS[f.field]
            if str(it[i]) == f.old:
                it[i] = float(f.new) if i > 3 else f.new
    return items


OFFICIAL_CSV = ROOT / "config" / "moha_gn.csv"
_CONS = dict(zip("කඛගඝඞඟචඡජඣඤඥටඨඩඪණඬතථදධනඳපඵබභමඹයරලවශෂසහළෆ",
                 "k k g g n g c c j j n n t t d d n d t t d d n d p p b b m b y r l v s s s h l p".split()))
_VOWS = {**dict.fromkeys("අආඇඈාැෑ", "a"), **dict.fromkeys("ඉඊිී", "i"), **dict.fromkeys("උඌුූ", "u"),
         **dict.fromkeys("එඒෙේ", "e"), **dict.fromkeys("ඔඕොෝ", "o"), "ං": "n"}


_TAM = dict(zip("கஙசஜஞடணதநபமயரலவழளறனஷஸ", "k n s s n t n t n p m y r l v l l r n s s".split()))


def sound(s: str) -> str:
    """The consonants of a name in one simple spelling, without direction words, to see whether two names are the same."""
    s = " ".join(w for w in re.split(r"[\s\-–/(),.]+", s.lower().replace("\u200d", "")) if w not in _WAY)
    s = "".join(_CONS.get(c) or _VOWS.get(c) or c for c in s)
    for a, b in (("th", "t"), ("dh", "d"), ("sh", "s"), ("ch", "c"), ("ph", "p"), ("w", "v"), ("f", "p"), ("ng", "n"), ("nd", "d"), ("mb", "b"), ("nk", "k")):
        s = s.replace(a, b)
    return re.sub(r"(.)\1+", r"\1", re.sub(r"[^bcdgjklmnprstvyh]", "", s)).replace("h", "")


def alike(a: str, b: str, least: float = 0.75) -> bool:
    import difflib
    x, y = sound(a), sound(b)
    if x == y or difflib.SequenceMatcher(None, x, y).ratio() >= least:
        return True
    turn = lambda t: "".join(sorted((sound(w) for w in t.split()), key=lambda w: w))   # "Halugama Pahala", "Pahala Halugama"
    return turn(a) == turn(b)


def _alike_tamil(ta: str, name: str) -> bool:
    """Tamil writes k/g, t/d, p/b and s/c/j with one letter each."""
    import difflib
    way = {"வடக்கு": "N", "தெற்கு": "S", "கிழக்கு": "E", "மேற்கு": "W"}
    if ways(name) in set("NSEW") and "".join(way[w] for w in way if w in ta) != ways(name):
        return False
    f = lambda t: re.sub(r"(.)\1+", r"\1", t.translate(str.maketrans("gdbcj", "ktpss")))
    t = "".join(_TAM.get(c, "") for w in re.split(r"[\s\-–/(),.]+", ta) if w not in ("வடக்கு", "தெற்கு", "கிழக்கு", "மேற்கு") for c in w)
    return difflib.SequenceMatcher(None, f(t), f(sound(name))).ratio() >= 0.5


_WAY = {"north": "N", "south": "S", "east": "E", "west": "W", "උතුර": "N", "දකුණ": "S", "නැගෙනහිර": "E", "බටහිර": "W",
        "උතුරු": "N", "දකුණු": "S", "බස්නාහිර": "W", "නිරිත": "SW", "ගිනිකොණ": "SE", "ගිනිකොන": "SE", "වයඹ": "NW", "ඊසාන": "NE",
        "uthuru": "N", "dakunu": "S", "dakuna": "S", "uthura": "N"}


def ways(s: str) -> str:
    return "".join(sorted(set("".join(_WAY.get(w, "") for w in re.findall(r"[a-z]+|[\u0d80-\u0dff]+", s.lower().replace("\u200d", ""))))))


def _order(s: str) -> str:
    """Sinhala typed with the kombuva before its consonant (නැෙගනහිර) in the right order."""
    return re.sub("(^|[\\s\u0dcf-\u0ddf])\u0dd9([\u0d9a-\u0dc6])", "\\1\\2\u0dd9", s)


def _whole(ours: str, theirs: str) -> str:
    """Our Sinhala name, cut at 50 bytes, with its last words completed from the official one."""
    w, o = ours.split(" "), theirs.split(" ")
    for i, x in enumerate(o):
        if len(x) > len(w[-1]) and sound(x).startswith(sound(w[-1])) and x[:1] == w[-1][:1]:
            new = w[:-1] + o[i:]
            twice = any(sound(x)[:5] == sound(y)[:5] and len(sound(x)) > 3 for j, x in enumerate(new) for y in new[:j])
            return theirs if twice else " ".join(new)
    return theirs


def official_names(gn: pd.DataFrame) -> pd.DataFrame:
    """Sinhala and Tamil names from the Ministry of Home Affairs' own list (config/moha_gn.csv).

    The division code joins the two lists, but in a few places (Eravur, some East/West pairs, new secretariats) they number
    divisions differently, so a row counts only when the name agrees too: first under the same code, then in the same
    divisional secretariat or, if the name is unique, district. The position belongs to the boundary data's English name. Our Sinhala spelling stays where both
    say the same; it is replaced where it was cut at 50 bytes, missing, or another village's name."""
    if not OFFICIAL_CSV.exists():
        return gn
    off = pd.read_csv(OFFICIAL_CSV, dtype=str, keep_default_na=False)
    by = {r.pcode: r for r in off.itertuples()}
    area = {}
    for r in off.itertuples():
        area.setdefault(r.pcode[:6], []).append(r)
        area.setdefault(r.pcode[:4], []).append(r)      # the district: new secretariats have renumbered divisions
    num = lambda s: [n.lstrip("0") for n in re.findall(r"\d+", s)]
    same = lambda a, b: alike(a, b) and ways(a) == ways(b) and num(a) == num(b)
    gn, done = gn.copy(), {"code": 0, "name": 0, "english": 0, "left": 0}
    others = {}   # the sounds of every division's official names in a divisional secretariat
    for k, rows in area.items():
        others[k] = {(sound(t), ways(t)) for r in rows for t in (r.name, r.name_si)}
    for i, r in gn.iterrows():
        o, name, ds = by.get(r.pcode), r["name"], r.pcode[:6]
        if o is not None and same(name, o.name):
            done["code"] += 1
        else:
            near = [x for x in area.get(ds, []) if same(name, x.name) and sound(name) == sound(x.name)]
            if not near:
                near = [x for x in area.get(r.pcode[:4], []) if same(name, x.name) and sound(name) == sound(x.name) and (not r.name_si or alike(r.name_si, x.name_si))]
            if len(near) == 1:
                o = near[0]
                done["name"] += 1
            elif o is not None and r.name_si and alike(r.name_si, o.name_si) and ways(r.name_si) == ways(o.name_si) and alike(o.name, o.name_si) \
                    and ways(o.name) == ways(o.name_si) and (ways(name) != ways(o.name) or not alike(name, o.name) and (sound(name), ways(name)) in others[ds]):
                gn.at[i, "name"] = name = o.name   # both Sinhala names agree: the English one was another village's
                done["english"] += 1
            elif o is not None and r.name_si and alike(r.name_si, o.name_si) and ways(r.name_si) == ways(o.name_si) and num(r.name_si) == num(o.name_si):
                done["code"] += 1                  # the same place with another English word (Colony, Janapadaya)
            else:
                done["left"] += 1
                continue
        si, mine = _order(o.name_si), _finish(name, r.name_si)
        if si and not mine:
            gn.at[i, "name_si"] = si
        elif si and ways(si) == ways(name):
            last = mine.split(" ")[-1]
            part = last not in _WAY and any(len(x) > len(last) and x.startswith(last) for x in si.split(" "))
            if len(r.name_si.encode()) >= 47 and (ways(mine) != ways(name) or part):   # cut at 50 bytes
                w = _whole(mine, si).split(" ")
                gn.at[i, "name_si"] = " ".join(x for j, x in enumerate(w) if not j or x != w[j - 1])
            elif ways(mine) != ways(name) or num(mine) != num(name) == num(si) \
                    or not alike(mine, si) and alike(si, name) and (sound(mine), ways(mine)) in others[ds]:
                gn.at[i, "name_si"] = si                                              # another village's name
        if o.name_ta and _alike_tamil(o.name_ta, name):
            gn.at[i, "name_ta"] = o.name_ta
    log.info("official names: %s", done)
    gn.attrs["official"] = done
    return gn


def official_district(items: list[list], gn: pd.DataFrame) -> list[list]:
    """The district map is simplified, so near a border it can put a place on the wrong side. A place that lies at least
    300 m inside another district on the official map of divisional secretariats gets that district, unless an official
    division of its name is within 4 km in the first one (then its point is probably on the wrong side of a river). Also,
    where the five nearest official divisions (the nearest within 600 m) all belong to one other district, that one."""
    import math
    from collections import defaultdict
    from shapely.geometry import Point, shape
    from shapely.strtree import STRtree
    parts = [(shape(f["geometry"]).buffer(0), f["properties"]["adm2_name"].lower().replace(" ", "_"))
             for f in json.loads(DS_GEOJSON.read_text())["features"]]
    tree, own = STRtree([p for p, _ in parts]), defaultdict(list)
    for p, d in parts:
        own[d].append(p)
    named = defaultdict(list)
    for r in gn.itertuples():
        named[sound(r.name), r.district].append((float(r.lat), float(r.lon)))
    for it in items:
        if len(it) > 7 and it[7] == "g":
            continue
        q = Point(it[6], it[5])
        d = next((parts[k][1] for k in tree.query(q) if parts[k][0].contains(q)), it[3])
        if d != it[3] and (it[0], it[3]) not in KEEP_DISTRICT and it[3] in own and min(p.distance(q) for p in own[it[3]]) * 111 >= 0.3 \
                and not any(math.hypot((x - it[5]) * 111, (y - it[6]) * 110) < 4 for x, y in named.get((sound(it[0]), it[3]), [])):
            it[3] = d
    cells = defaultdict(list)
    for r in gn.itertuples():
        a, o = float(r.lat), float(r.lon)
        cells[round(a * 20), round(o * 20)].append((a, o, r.district))
    for it in items:
        if len(it) > 7 and it[7] == "g":
            continue
        a, o = it[5], it[6]
        near = sorted((math.hypot((x - a) * 111, (y - o) * 111 * math.cos(math.radians(a))), d)
                      for i in (-1, 0, 1) for j in (-1, 0, 1) for x, y, d in cells.get((round(a * 20) + i, round(o * 20) + j), []))[:5]
        if len(near) == 5 and near[0][0] <= 0.6 and len({d for _, d in near}) == 1:
            it[3] = near[0][1]
    return items


def fetch_osm() -> list[dict]:
    last = None
    for url in OVERPASS:
        try:
            r = requests.post(url, data={"data": QUERY}, timeout=300,
                              headers={"User-Agent": "lanka-weather/0.1 (+https://github.com/X-355/lanka-weather)"})
            r.raise_for_status()
            els = r.json()["elements"]
            log.info("Overpass %s: %d places", url, len(els))
            return els
        except Exception as e:
            log.warning("Overpass %s failed: %s", url, e)
            last = e
    raise RuntimeError(f"all Overpass servers failed: {last}")


def build_osm(elements: list[dict]) -> pd.DataFrame:
    shapes = _shapes()
    postal = pd.read_csv(POSTAL_CSV, dtype=str, keep_default_na=False)
    pindex: dict[str, list[tuple[float, float]]] = {}
    for r in postal.itertuples():
        pindex.setdefault(norm(r.name), []).append((float(r.lat), float(r.lon)))
    km = lambda a, b: math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 111 * math.cos(math.radians(a[0])))
    rows, outside, dup = [], 0, 0
    for e in elements:
        t = e.get("tags", {})
        name = (t.get("name:en") or t.get("name") or "").strip()
        if not name:
            continue
        lat, lon = e["lat"], e["lon"]
        d = district_of(shapes, lat, lon)
        if d is None:
            outside += 1
            continue
        if any(km((lat, lon), q) <= 3 for q in pindex.get(norm(name), [])):
            dup += 1
            continue
        rows.append({"name": name, "name_si": t.get("name:si", ""), "name_ta": t.get("name:ta", ""),
                     "district": d, "place": t.get("place", ""), "lat": round(lat, 5), "lon": round(lon, 5),
                     "osm_id": e["id"]})
    log.info("OSM: %d kept, %d outside Sri Lanka, %d already in the postal list", len(rows), outside, dup)
    df = pd.DataFrame(rows)
    if len(df):
        df = df.drop_duplicates(["name", "district", "lat", "lon"]).sort_values(["district", "name"])
    return df


def refresh() -> dict:
    els = fetch_osm()
    df = build_osm(els)
    if len(df) < 1000:  # a truncated response would silently shrink the finder; keep last month's file
        raise RuntimeError(f"only {len(df)} OSM places after filtering — refusing to overwrite {OSM_CSV.name}")
    df.to_csv(OSM_CSV, index=False)
    return {"osm_places": len(df)}


# ----------------------------------------------------------------------------- GN divisions (official)

HDX_PACKAGE = "https://data.humdata.org/api/3/action/package_show?id=cod-ab-lka"
GN_CSV = ROOT / "config" / "gn_divisions.csv"
SINHALA = re.compile(r"[඀-෿]")
TAMIL = re.compile(r"[஀-௿]")


def _district_key(name: str) -> str | None:
    from .config import towns
    alias = {"moneragala": "monaragala", "nuwaraeliya": "nuwara_eliya", "mulativu": "mullaitivu", "mullativu": "mullaitivu"}
    n = re.sub(r"[^a-z]", "", (name or "").lower()).removesuffix("district")
    if n in alias:
        return alias[n]
    for t in towns():
        if re.sub(r"[^a-z]", "", t.name.lower()) == n:
            return t.key
    return None


def gn_from_shapefile(shp_path) -> pd.DataFrame:
    """One row per Grama Niladhari division: names (EN/SI/TA), official district, a point inside the polygon."""
    import shapefile  # pyshp
    from shapely.geometry import shape

    r = shapefile.Reader(str(shp_path))
    fields = [f[0] for f in r.fields[1:]]
    log.info("GN shapefile fields: %s", fields)
    low = {f.lower(): f for f in fields}
    pick = lambda *names: next((low[n] for n in names if n in low), None)
    f_en = pick("adm4_name", "adm4_en", "adm4_name_en", "adm4name")
    f_d = pick("adm2_name", "adm2_en", "adm2_name_en", "adm2name")
    f_code = pick("adm4_pcode", "adm4_pcod", "adm4pcode")
    if not f_en or not f_d:
        raise RuntimeError(f"unexpected GN fields: {fields}")
    rows = []
    for sr in r.iterShapeRecords():
        rec = sr.record.as_dict()
        en = str(rec[f_en]).strip()
        d = _district_key(str(rec[f_d]))
        if not en or not d or not sr.shape.points:
            continue
        si = next((str(v) for k, v in rec.items() if isinstance(v, str) and SINHALA.search(v) and k.lower().startswith("adm4")), "")
        ta = next((str(v) for k, v in rec.items() if isinstance(v, str) and TAMIL.search(v) and k.lower().startswith("adm4")), "")
        pt = shape(sr.shape.__geo_interface__).representative_point()
        rows.append({"name": en, "name_si": si, "name_ta": ta, "district": d, "pcode": rec.get(f_code, "") if f_code else "",
                     "lat": round(pt.y, 5), "lon": round(pt.x, 5)})
    return pd.DataFrame(rows)


def refresh_gn() -> dict:
    import tempfile
    import zipfile

    meta = requests.get(HDX_PACKAGE, timeout=60).json()["result"]
    res = next(x for x in meta["resources"] if x["name"].endswith(".shp.zip"))
    with tempfile.TemporaryDirectory() as tmp:
        zpath = f"{tmp}/adm.zip"
        with requests.get(res["url"], stream=True, timeout=600) as resp:
            resp.raise_for_status()
            with open(zpath, "wb") as f:
                for chunk in resp.iter_content(1 << 20):
                    f.write(chunk)
        with zipfile.ZipFile(zpath) as z:
            names = z.namelist()
            adm4 = [n for n in names if re.search(r"adm(in)?_?4[^/]*\.shp$", n, re.I)]
            if not adm4:
                raise RuntimeError(f"no admin-4 shapefile in {res['name']}: {names[:20]}")
            stem = adm4[0][:-4]
            for ext in (".shp", ".shx", ".dbf", ".cpg", ".prj"):
                if stem + ext in names:
                    z.extract(stem + ext, tmp)
            df = gn_from_shapefile(f"{tmp}/{stem}.shp")
    if len(df) < 10000:  # Sri Lanka has ~14,000 GN divisions
        raise RuntimeError(f"only {len(df)} GN divisions parsed — refusing to overwrite {GN_CSV.name}")
    df.sort_values(["district", "name"]).to_csv(GN_CSV, index=False)
    log.info("GN divisions: %d (source updated %s)", len(df), meta.get("metadata_modified"))
    return {"gn_divisions": len(df), "hdx_updated": meta.get("metadata_modified")}
