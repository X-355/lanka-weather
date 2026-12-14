"""Build site/data/clubs.json: Sri Lankan cricket clubs and club grounds for the Cricket Weather tab's search.

Source: the clubs and venues listed on Sri Lanka Cricket's club tournament pages (srilankacricket.lk: Men's Major
Club Tournament 2025 and Tier B 2026), read on 14 Dec 2026. SLC publishes no club directory with addresses, so each
club is placed at its home town (the town in its name, or its home ground's town where well known). Clubs whose base
isn't clear (Ace Capital CC, United Southern CC, Leo CC) are left out rather than guessed.
Run: python experiments/clubs/build_clubs.py
"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "experiments/schools"))
from build_schools import fold

CLUBS = [  # name, town, tier
    ("Colombo Cricket Club", "Colombo", "Major Club"), ("Police Sports Club", "Colombo", "Major Club"),
    ("Tamil Union Cricket & Athletic Club", "Colombo", "Major Club"), ("Colts Cricket Club", "Colombo", "Major Club"),
    ("Bloomfield Cricket & Athletic Club", "Colombo", "Major Club"), ("Burgher Recreation Club", "Colombo", "Major Club"),
    ("Nondescripts Cricket Club", "Colombo", "Major Club"), ("Moors Sports Club", "Colombo", "Major Club"),
    ("Nugegoda Sports & Welfare Club", "Nugegoda", "Major Club"), ("Kurunegala Youth Cricket Club", "Kurunegala", "Major Club"),
    ("Badureliya Sports Club", "Maggona", "Major Club"), ("Panadura Sports Club", "Panadura", "Major Club"),
    ("Chilaw Marians Cricket Club", "Chilaw", "Major Club"),
    ("Kurunegala Sports Club", "Kurunegala", "Tier B"), ("Negombo Cricket Club", "Negombo", "Tier B"),
    ("Kandy Customs Sports Club", "Kandy", "Tier B"), ("Sri Lanka Army Sports Club", "Panagoda", "Tier B"),
    ("Galle Cricket Club", "Galle", "Tier B"), ("Ragama Cricket Club", "Ragama", "Tier B"),
    ("Sebastianites Cricket & Athletic Club", "Moratuwa", "Tier B"), ("Moratuwa Sports Club", "Moratuwa", "Tier B"),
    ("Sri Lanka Navy Sports Club", "Welisara", "Tier B"),
]
GROUNDS = [  # name, town (venues on SLC's club fixtures)
    ("CCC ground", "Colombo"), ("Colts / Havelock Park", "Colombo"), ("Police Park", "Colombo"), ("BRC ground", "Colombo"),
    ("NCC ground", "Colombo"), ("Moors ground", "Colombo"), ("P. Sara Oval", "Colombo"), ("Bloomfield ground", "Colombo"),
    ("Welagedara Stadium", "Kurunegala"), ("Surrey Village ground", "Maggona"), ("Panadura Esplanade", "Panadura"),
    ("De Soysa (Moratuwa) Stadium", "Moratuwa"), ("Army ground", "Panagoda"), ("Army ground", "Dombagoda"),
    ("Salawa Army ground", "Kosgama"), ("Air Force ground", "Katunayake"),
]

gaz = json.loads((ROOT / "site/data/gazetteer.json").read_text())["rows"]
idx = {}
for r in gaz:
    r = list(r) + [""] * (8 - len(r)); k = fold(r[0])
    if k and (k not in idx or (idx[k][7] in ("o", "g") and r[7] not in ("o", "g"))): idx[k] = r
for t in json.loads((ROOT / "site/data/meta.json").read_text())["towns"]:
    idx[fold(t["name"])] = [t["name"], "", "", t["key"], "", t["lat"], t["lon"], "d"]   # district capitals win
rows, miss = [], []
for name, town, kind in [(n, t, k) for n, t, k in CLUBS] + [(n, t, "ground") for n, t in GROUNDS]:
    p = idx.get(fold(town))
    if not p: miss.append((name, town)); continue
    rows.append([name, p[0], p[3], round(p[5], 4), round(p[6], 4), kind])
(ROOT / "site/data/clubs.json").write_text(json.dumps({"source": "Sri Lanka Cricket club tournament pages (srilankacricket.lk), 14 Dec 2026",
    "fields": ["club or ground", "town", "district", "lat", "lon", "kind"], "rows": rows}, ensure_ascii=False, separators=(",", ":")))
print(len(rows), "rows; unmatched:", miss)
