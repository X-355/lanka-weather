"""Compare every school in schools.json with the Ministry of Education's list of government schools (2024) and with
OpenStreetMap: is its town right? Prints the likely matches with the town in their address; for OpenStreetMap only the
distance and the nearest town, never a school's own position. Nothing is saved."""
import collections, io, json, math, re, sys, time
from difflib import SequenceMatcher
from pathlib import Path
import pdfplumber, requests
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from lankaweather.gazetteer import OVERPASS
H = {"User-Agent": "lanka-weather (github.com/X-355/lanka-weather)"}
km = lambda a, b, c, d: math.hypot((a - c) * 111, (b - d) * 111 * math.cos(math.radians(a)))
STOP = set("the of and college colege collage vidyalaya vidyalayam vidyalaya vidyala vidayalaya maha madya madhya kanishta primary national school central balika boys girls ladies "
           "mv mmv ns kv gmms gtms mmkv kmv bmv v m pv tmv tmmv cc g t mixed government muslim tamil sinhala model junior senior international".split())


def toks(s):
    s = re.sub(r"['’`]", "", s.lower()); s = re.sub(r"\b([a-z])\.(?=[a-z]\b)", r"\1", s); s = re.sub(r"[^a-z]+", " ", s)
    out = []
    for w in s.split():
        if w in STOP or len(w) < 2: continue
        w = w.replace("th", "t").replace("dh", "d").replace("w", "v").replace("ee", "i").replace("oo", "u").replace("ph", "p").replace("sh", "s").replace("y", "i")
        out.append(re.sub(r"(.)\1+", r"\1", w))
    return out


def like(a, b):
    """share of the words of a found in b, spelling-tolerant"""
    if not a or not b: return 0
    return sum(max(SequenceMatcher(None, x, y).ratio() if x[0] == y[0] else 0 for y in b) ** 4 for x in a) / len(a)


moe = []
for i in range(1, 11):
    r = requests.get(f"https://dmb.moe.gov.lk/2024/01/01_PDF/Tbl202401{i:02d}.pdf", headers=H, timeout=120); r.raise_for_status()
    with pdfplumber.open(io.BytesIO(r.content)) as p:
        for page in p.pages:
            for tb in page.extract_tables():
                for row in tb:
                    c = [re.sub(r"\s+", " ", x or "").strip() for x in row]
                    if len(c) < 9 or not re.fullmatch(r"\d+", c[1]): continue
                    d = next((k for k, x in enumerate(c) if re.match(r"\d\d\.[A-Z]", x)), None)
                    if d: moe.append((c[1], c[2], c[3], c[d][3:], c[d + 1], c[d + 2]))
print("MOE", len(moe), collections.Counter(m[3] for m in moe))
if "--lists" in sys.argv or __import__("os").environ.get("LISTS"):
    for m in moe: print("M|" + "|".join(m))
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from build_schools import BASE, PAGES, SCHOOLISH, Cells
    for pg in PAGES:
        par = Cells(); par.feed(requests.get(BASE + pg, headers=H, timeout=60).text)
        for row in par.rows:
            cell = next((c for c in row if SCHOOLISH.search(c) and len(c) < 90), None)
            if cell and cell.lower() != "school": print("C|" + pg[:-1].replace("member-schools-", "").replace("tournament-", "") + "|" + cell)
    sys.exit()
osm = []
Q = """[out:json][timeout:280];area["ISO3166-1"="LK"][admin_level=2]->.a;(nwr["amenity"~"^(school|college)$"]["name"](area.a););out center tags;"""
for url in OVERPASS * 2:
    try:
        els = requests.post(url, data={"data": Q}, timeout=300, headers=H).json()["elements"]
        if len(els) > 500: break
    except Exception as e: print(url, type(e).__name__); time.sleep(10)
gaz = json.loads((ROOT / "site/data/gazetteer.json").read_text())["rows"]; towns = [g for g in gaz if len(g) < 8]
for e in els:
    t, c = e["tags"], e.get("center", e)
    n = " / ".join(x for x in (t.get("name:en"), t.get("name"), t.get("alt_name")) if x and re.search("[A-Za-z]", x))
    if n: osm.append((n, toks(n), c["lat"], c["lon"]))
print("OSM", len(osm))
M = [(m, toks(m[1]), toks(m[1] + " " + m[2])) for m in moe]
for s in json.loads((ROOT / "site/data/schools.json").read_text())["rows"]:
    name, town, dist, la, lo = s[:5]
    a = toks(name); tt = toks(re.sub(r"\(Colombo \d+\)", "", town)); core = [w for w in a if like([w], tt) < .8] or a
    c = []
    for m, n, full in M:
        k = like(core, n)
        if k < .6: continue
        c.append((k + .35 * like(tt, full) + .15 * (dist.replace("_", "")[:6] == re.sub("[^a-z]", "", m[3].lower())[:6]) + .1 * like(n, a + tt), m))
    c.sort(key=lambda x: -x[0])
    o = []
    for n, k, x, y in osm:
        q = like(core, k)
        if q >= .75: o.append((q + .3 * like(tt, k) - min(km(la, lo, x, y), 60) / 100, n, x, y))
    o.sort(key=lambda x: -x[0])
    ot = []
    for q, n, x, y in o[:3]:
        w = min((km(x, y, g[5], g[6]), g[0], g[3]) for g in towns); ot.append([round(q, 2), n[:60], round(km(la, lo, x, y), 1), w[1], w[2], round(w[0], 1)])
    print("S|" + json.dumps([name, town, dist, [[round(q, 2)] + list(m[1:]) for q, m in c[:4]], ot], ensure_ascii=False))
