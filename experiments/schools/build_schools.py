"""Build site/data/schools.json: Sri Lankan schools that play SLSCA cricket, with the town each is in, for the
Cricket Weather tab's "Your ground" search.

Source: the Sri Lanka Schools Cricket Association's public member-school lists (schoolscricket.lk). Only the
school name and its town are kept; the lists' teacher names and phone numbers are never read into the output.
Each town is matched to the site's own place list (site/data/gazetteer.json) to get a location; schools whose
town can't be matched are left out and counted.

Run: python experiments/schools/build_schools.py   (by .github/workflows/schools.yml)
"""
import json, re, sys, unicodedata, urllib.request
from html.parser import HTMLParser
from pathlib import Path

from merge import merge

ROOT = Path(__file__).resolve().parents[2]
BASE = "https://schoolscricket.lk/"
PAGES = ["member-schools-under-13-division-1/", "tournament-under-13-division-2/", "tournament-under-13-division-3/",
         "member-schools-under-15-division-1/", "member-schools-under-15-division-2/", "member-schools-under-15-division-3/",
         "tournament-under-17-division-1/", "member-schools-under-17-division-2/", "tournament-under-17-division-3/",
         "tournament-under-19-division-1/tier-a/", "tournament-under-19-division-1/tier-b-2/",
         "tournament-under-19-division-2/tier-a/", "tournament-under-19-division-2/tier-b/",
         "member-schools-under-19-division-3/level-1/", "member-schools-under-19-division-3/level-2/",
         "member-schools-under-19-girls-cricket-division-1/"]
SCHOOLISH = re.compile(r"college|vidyal|school|\bm\.?m\.?v\b|\bmv\b|\bns\b|central|academy|collage|colege|pirivena", re.I)


class Cells(HTMLParser):
    """Collects the text of each table row's cells."""
    def __init__(self):
        super().__init__(); self.rows, self.row, self.cell = [], None, None
    def handle_starttag(self, tag, a):
        if tag == "tr": self.row = []
        elif tag in ("td", "th") and self.row is not None: self.cell = []
    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None and self.row is not None:
            self.row.append(" ".join("".join(self.cell).split())); self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row); self.row = None
    def handle_data(self, d):
        if self.cell is not None: self.cell.append(d)


def fold(t):
    t = unicodedata.normalize("NFKD", (t or "").lower())
    t = "".join(c for c in t if not unicodedata.combining(c) or ord(c) > 0x0D00)
    t = re.sub(r"[^\w]", "", t)
    t = re.sub(r"([a-z])h", lambda m: m.group(1) if m.group(1) in "tdkgbpc" else m.group(0), t)
    return re.sub(r"([a-z])\1+", r"\1", t).replace("v", "w")


ALIAS = {"udammita": "udammita south", "col": "colombo", "colomb": "colombo", "coombo": "colombo", "mtl": "mount lavinia", "mt lavinia": "mount lavinia",
         "mt. lavinia": "mount lavinia", "mt.lavinia": "mount lavinia", "kollupitiya": "colombo 3", "kotahena": "colombo 13",
         "borella": "colombo 8", "grandpass": "colombo 14", "mutwal": "colombo 15", "dematagoda": "colombo 9",
         "maradana": "colombo 10", "bambalapitiya": "colombo 4", "wellawatte": "colombo 6", "pettah": "colombo 11",
         "awissawella": "avissawella", "rathnapura": "ratnapura", "anuradapura": "anuradhapura", "troncomalee": "trincomalee",
         "vauniya": "vavuniya", "hambanthota": "hambantota", "ambalanthota": "ambalantota", "ebilipitiya": "embilipitiya",
         "malambe": "malabe", "benthota": "bentota", "mathugama": "matugama", "kotte": "sri jayawardenepura kotte",
         "theldeniya": "teldeniya", "pelmdulla": "pelmadulla", "kiirindiwela": "kirindiwela", "meerigama": "mirigama",
         "tissamaharamaya": "tissamaharama", "pelawatte": "pelwatta", "pelwatte": "pelwatta", "peellawatte": "pelwatta", "mahara": "kadawatha", "pothuvila": "payagala",
         "pothuwila": "payagala", "poothuwila": "payagala", "galahitiyawa": "ganemulla", "mulathiew": "mullaitivu", "thelippalei": "tellippalai", "thelippalai": "tellippalai"}



# Colombo's postal numbers and the area each one is (shown as "Maradana (Colombo 10)").
COLOMBO_NO = {1: "Fort", 2: "Slave Island", 3: "Kollupitiya", 4: "Bambalapitiya", 5: "Havelock Town", 6: "Wellawatte",
              7: "Cinnamon Gardens", 8: "Borella", 9: "Dematagoda", 10: "Maradana", 11: "Pettah", 12: "Hulftsdorp",
              13: "Kotahena", 14: "Grandpass", 15: "Mattakkuliya"}
AREA_NO = {v: k for k, v in COLOMBO_NO.items()} | {"Mount Lavinia": None, "Mutwal": 15, "Maligawatte": 10, "Khettarama": 10}


def colombo_area(allp, n):
    """[display name, district, lat, lon] for Colombo n, from the place list (Colombo district first)."""
    area = COLOMBO_NO[n]
    for key in (area, f"Colombo {n}"):
        c = [x for x in allp.get(fold(key), []) if x[3] == "colombo"] or allp.get(fold(key), [])
        if c:
            return [f"{area} (Colombo {n})", c[0][3], c[0][5], c[0][6]]
    return None


# Colombo schools the lists give without a number, from people who know them (14–15 Dec 2026).
COLOMBO_FIX = {"asokacolege": 10, 'royalinstitutecolege': 5, 'ecoleinternationalscol': 5}  # Ecole International: Park Road, Colombo 5   # Royal Institute: the list says "Colombo", so its main Havelock Town campus

TOWN_FIX = {'gatewaycolege': "Nawala"}   # Gateway College, Nawala

# Schools that play cricket but aren't in the SLSCA member lists, added on request: (name, Colombo number or town).
EXTRA = [("Colombo International School", 7)]   # Gregory's Road, Colombo 7 (15 Dec 2026)

# Town names that exist in several districts: the district of the town the schools are in (checked by hand).
PREFER = {"abhayapura": "trincomalee", "adampan": "mannar", "akurana": "kandy", "aluthgama": "kalutara", "alutgama": "kalutara",
    "ambalangoda": "galle", "ampitiya": "kandy", "ananthapuram": "kilinochchi", "aananthapuram": "kilinochchi", "asgiriya": "kandy",
    "atala": "kegalle", "athala": "kegalle", "baddegama": "galle", "balapitiya": "galle", "ballapitiya": "galle", "bandaragama": "kalutara",
    "bopitiya": "gampaha", "dambagalla": "monaragala", "dambulla": "matale", "dikwella": "matara", "dikwela": "matara",
    "dodangoda": "kalutara", "dombagoda": "kalutara", "galagedara": "kandy", "gampaha": "gampaha", "gampola": "kandy",
    "gothatuwa": "colombo", "hanwella": "colombo", "henegama": "gampaha", "hettipola": "kurunegala", "homagama": "colombo",
    "horetuduwa": "colombo", "imaduwa": "galle", "ipalogama": "anuradhapura", "ipologama": "anuradhapura", "kadawatha": "gampaha",
    "kahawatta": "ratnapura", "kaikawala": "matale", "kalawana": "ratnapura", "kalpitiya": "puttalam", "kandana": "gampaha",
    "kandy": "kandy", "karawita": "ratnapura", "kelegama": "kegalle", "keppetipola": "badulla", "keselwatta": "kalutara",
    "kinigama": "badulla", "kirindiwela": "gampaha", "kokuvil": "jaffna", "kottawa": "colombo", "kovilkulam": "vavuniya",
    "kurunduwatta": "kandy", "mahadivulwewa": "trincomalee", "maharagama": "colombo", "mawathagama": "kurunegala",
    "medagama": "monaragala", "minuwangoda": "gampaha", "morawaka": "matara", "mudungoda": "gampaha", "mulleriyawa": "colombo",
    "neluwa": "galle", "nugawela": "kandy", "opatha": "galle", "pamunugama": "gampaha", "panagamuwa": "kurunegala",
    "pannala": "kurunegala", "pelawatte": "monaragala", "pelwatta": "monaragala", "pelwaththa": "monaragala", "peellawatte": "monaragala",
    "polgolla": "kandy", "pussellawa": "kandy", "rajagiriya": "colombo", "tuntota": "kegalle", "urapola": "gampaha",
    "wariyapola": "kurunegala", "wattegama": "kandy", "welikanda": "polonnaruwa", "wilgamuwa": "matale", "yakkala": "gampaha",
    "angoda": "colombo", "galahitiyawa": "gampaha", "kaduwela": "colombo", "kochchikade": "gampaha"}
PREFER = {fold(k): v for k, v in PREFER.items()}   # same spelling rules as the place index (Yakkala -> yakala)


# Two villages called Udammita: the school is at Udammita, Kotugoda (Ministry of Education school census 2024, no. 1536).
PLACE_FIX = {fold("Dr.Kulasinghe College"): (7.1136, 79.892)}


def apply_fixes(rows):
    """Town corrections (config/school_fixes.csv), each checked against the Ministry of Education's list of government
    schools on 30 December 2026. A row with school "*" is for every school of that town."""
    import csv
    fixes = {}
    for f in csv.DictReader(open(ROOT / "config" / "school_fixes.csv", encoding="utf-8")):
        fixes[f["school"], f["town"]] = f
    for r in rows:
        f = fixes.get((r[0], r[1])) or fixes.get(("*", r[1]))
        if f and (f["school"] != "*" or f["new_district"] == r[2] or f["why"] == "Colombo District"):
            r[1], r[2], r[3], r[4] = f["new_town"], f["new_district"], float(f["lat"]), float(f["lon"])
    # one school listed under two towns is now twice in one town: join the age groups
    order = lambda a: (int(re.sub(r"\D", "", a) or 0), a)
    out = {}
    for r in rows:
        k = (r[0], r[1])
        if k not in out: out[k] = r; continue
        e = out[k]
        if "school" not in e[5]: e[5] = " ".join(sorted(set(e[5].split()) | set(r[5].split()), key=order))
        also = sorted({x for q in (e, r) if len(q) > 6 for x in q[6].split(", ")})
        if also: e[6:] = [", ".join(also)]
    return list(out.values())


def clean(raw):
    s = re.sub(r"\s+", " ", raw.replace("’", "'").replace("”", "'").replace("©", "")).strip()
    s = re.sub(r"\(\s*[A-D]\s*\)", "", s)
    s = re.sub(r"\bJa[\s-]*Ela\b", "Ja-Ela", s, flags=re.I).replace("Ja-Ela", "JAELA")   # keep its hyphen out of the split
    s = s.strip(" –—-,")
    m = re.match(r"^(.*?)\s*[–—-]\s*([^–—-]+)$", s)
    if m and SCHOOLISH.search(m.group(1)):
        name, town = m.group(1), m.group(2)
    elif "," in s:
        name, town = s.rsplit(",", 1)
    else:
        name, town = s, ""
    name = re.sub(r"[\s,–—-]+$", "", name).strip()
    name = re.sub(r"\s+(e|[A-D])$", "", name)                         # stray letters: "Carey College e", "Ananda College B"
    town = re.sub(r"\b(BT\d|[A-D]\.?)$", "", town.strip()).strip(" ,.-–")
    m = re.match(r"^(?:col(?:omb|ombo|oombo)?|coombo|colomb)\.?\s*0?(\d{1,2})\b", town, re.I)   # "Colombo 07", "Col 08", "COOMBO 14"
    if m and 1 <= int(m.group(1)) <= 15:
        town = f"Colombo {int(m.group(1))}"
    else:
        town = re.sub(r"\s+\d+$", "", town).strip()
    if name.isupper() or name.islower():
        name = re.sub(r"'S\b", "'s", name.title())
    name = " ".join(w[:1].upper() + w[1:] for w in name.split())          # "Royal college" -> "Royal College"
    name = re.sub(r"\b(Mmv|Mv|Ns|Mvv|Mmv)\b", lambda m: m.group(0).upper(), name)
    name = re.sub(r"\b([A-Z])\.([a-z])", lambda m: m.group(1) + "." + m.group(2).upper(), name)   # D.s.Senanayake
    name, town = name.replace("JAELA", "Ja-Ela").replace("Jaela", "Ja-Ela"), town.replace("JAELA", "Ja-Ela").replace("Jaela", "Ja-Ela")
    return name, town


def build_all():
    """fold(name) -> every place of that name, best-ranked first."""
    gaz = json.loads((ROOT / "site/data/gazetteer.json").read_text())["rows"]
    rank = lambda r: (r[7] == "d", r[7] not in ("o", "g"), bool(r[4]), bool(r[1]) + bool(r[2]))
    out = {}
    for r in gaz:
        r = list(r) + [""] * (8 - len(r))
        if fold(r[0]): out.setdefault(fold(r[0]), []).append(r)
    for t in json.loads((ROOT / "site/data/meta.json").read_text())["towns"]:
        out.setdefault(fold(t["name"]), []).append([t["name"], "", "", t["key"], "", t["lat"], t["lon"], "d"])
    for k in out:
        out[k].sort(key=rank, reverse=True)
    return out


def build_index():
    """fold(name) -> best place of that name. Several places can share a name (two Ambalangodas, Kandana in Gampaha
    and in Badulla): district capitals first, then postal towns, then places with Sinhala and Tamil names (the
    better-known one), then the rest."""
    gaz = json.loads((ROOT / "site/data/gazetteer.json").read_text())["rows"]
    rank = lambda r: (r[7] == "d", r[7] not in ("o", "g"), bool(r[4]), bool(r[1]) + bool(r[2]))
    index = {}
    for r in gaz:
        r = list(r) + [""] * (8 - len(r))
        k = fold(r[0])
        if k and (k not in index or rank(r) > rank(index[k])):
            index[k] = r
    for t in json.loads((ROOT / "site/data/meta.json").read_text())["towns"]:
        index[fold(t["name"])] = [t["name"], "", "", t["key"], "", t["lat"], t["lon"], "d"]
    return index


def main():
    index = build_index()
    import difflib
    keys = list(index)

    def place(town, name):
        cands = [ALIAS.get(town.lower().strip(), ""), town, town.split()[0] if town else ""]   # an alias wins
        cands += [p.strip() for p in re.split(r"[,–—-]", town) if p.strip()]
        cands += [w for w in re.split(r"[\s,–—-]+", name)[::-1] if len(w) > 3]     # "Kandy Model School" etc.
        for c in cands:
            c = ALIAS.get(c.lower(), c)
            if c and fold(c) in index:
                return index[fold(c)]
        # spelling-tolerant: the town (then each word of the name) against the place list, strict cutoff
        for c in [town] + [p.strip() for p in re.split(r"[,–—-]", town)]:
            k = fold(ALIAS.get(c.lower(), c))
            if len(k) >= 6:
                m = difflib.get_close_matches(k, keys, n=1, cutoff=0.88)
                if m:
                    return index[m[0]]
        return None

    allp = build_all()
    out, missing = {}, []
    for p in PAGES:
        req = urllib.request.Request(BASE + p, headers={"User-Agent": "lanka-weather (+https://github.com/X-355/lanka-weather)"})
        html = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
        par = Cells(); par.feed(html)
        age = re.search(r"under-(\d+)", p).group(1) + ("G" if "girls" in p else "")
        items = []
        for row in par.rows:
            cell = next((c for c in row if SCHOOLISH.search(c) and len(c) < 90), None)   # the school cell only
            if not cell or cell.lower() == "school":
                continue
            name, town = clean(cell)
            if town.lower() in ("colombo", "") and fold(name) in TOWN_FIX:
                town = TOWN_FIX[fold(name)]
            if town.lower() in ("colombo", "") and fold(name) in COLOMBO_FIX:
                town = f"Colombo {COLOMBO_FIX[fold(name)]}"
            mn = re.fullmatch(r"colombo (\d{1,2})", ALIAS.get(town.lower().strip(), town).lower())
            if mn and int(mn.group(1)) in COLOMBO_NO and (ar := colombo_area(allp, int(mn.group(1)))):
                items.append([name, [[ar[0], "", "", ar[1], "", ar[2], ar[3], "c"]]]); continue
            pl = place(town, name)
            if not pl:
                missing.append(cell); continue
            items.append([name, allp.get(fold(pl[0]), [pl])])
        # A town name shared by places in several districts: take the district of the schools listed around it
        # (the lists are grouped by region), else the best-known place of that name.
        def pick_pref(c):
            want = PREFER.get(fold(c[0][0]))
            return next((x for x in c if x[3] == want), None) if want else None
        items = [[n, ([pick_pref(c)] if pick_pref(c) else c)] for n, c in items]
        fixed = [c[0][3] if len({x[3] for x in c}) == 1 else None for _, c in items]
        n = 0
        for i, (name, cands) in enumerate(items):
            pl = cands[0]
            if fixed[i] is None:
                near = [fixed[j] for j in range(max(0, i - 6), min(len(items), i + 7)) if j != i and fixed[j]]
                best = max(cands, key=lambda c: (near.count(c[3]), cands.index(c) * -1))
                if near.count(best[3]) > 0:
                    pl = best
            key = (fold(name), fold(pl[0]))
            e = out.setdefault(key, {"n": name, "t": pl[0], "d": pl[3], "lat": round(pl[5], 4), "lon": round(pl[6], 4), "a": set()})
            e["a"].add(age); n += 1
        print(f"{p}: {n} schools", file=sys.stderr)
    # A school listed both as plain "Colombo" and with its Colombo number: keep the numbered (exact) one.
    exact = {k[0]: k for k, e in out.items() if "(Colombo " in e["t"]}
    for k in [k for k, e in out.items() if e["t"] == "Colombo" and k[0] in exact]:
        out[exact[k[0]]]["a"] |= out.pop(k)["a"]
    # The lists sometimes give one school two Colombo numbers (Isipathana: 5 and 8): keep the one most of its teams use.
    groups = {}
    for k, e in out.items():
        if "(Colombo " in e["t"]: groups.setdefault(k[0], []).append(k)
    for ks in groups.values():
        if len(ks) > 1:
            keep = max(ks, key=lambda k: len(out[k]["a"]))
            for k in ks:
                if k != keep: out[keep]["a"] |= out.pop(k)["a"]
    extra_rows = []
    for name, where in EXTRA:
        ar = colombo_area(allp, where) if isinstance(where, int) else None
        if ar and not any(fold(name) == k[0] for k in out):
            extra_rows.append([name, ar[0], ar[1], round(ar[2], 4), round(ar[3], 4), "school (not in SLSCA lists)"])
    for k, e in out.items():
        if k[0] in PLACE_FIX: e["lat"], e["lon"] = PLACE_FIX[k[0]]
    order = lambda a: (int(re.sub(r"\D", "", a)), a)
    rows = sorted(([e["n"], e["t"], e["d"], e["lat"], e["lon"], " ".join("U" + a for a in sorted(e["a"], key=order))]
                   for e in out.values()), key=lambda r: r[0].lower())
    rows = sorted(rows + extra_rows, key=lambda r: r[0].lower())
    rows = merge(apply_fixes(rows))   # towns checked by hand; one row per school where only the spelling differs (merge.py)
    dst = ROOT / "site/data/schools.json"
    dst.write_text(json.dumps({"source": "Sri Lanka Schools Cricket Association member-school lists (schoolscricket.lk)",
                               "fields": ["school", "town", "district", "lat", "lon", "age groups", "also spelled"], "rows": rows},
                              ensure_ascii=False, separators=(",", ":")))
    print(json.dumps({"schools": len(rows), "unmatched": len(set(missing)), "unmatched_sample": sorted(set(missing))[:40]}, indent=1))


if __name__ == "__main__":
    main()
