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
from build_schools import apply_fixes, fold, build_index, build_all, colombo_area

CLUBS = [  # name, town, tier
    ("Colombo Cricket Club", "Colombo 7", "Major Club"), ("Police Sports Club", "Colombo 5", "Major Club"),
    ("Tamil Union Cricket & Athletic Club", "Colombo 8", "Major Club"), ("Colts Cricket Club", "Colombo 5", "Major Club"),
    ("Bloomfield Cricket & Athletic Club", "Colombo 7", "Major Club"), ("Burgher Recreation Club", "Colombo 5", "Major Club"),
    ("Nondescripts Cricket Club", "Colombo 7", "Major Club"), ("Moors Sports Club", "Colombo 2", "Major Club"),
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
    ("CCC ground", "Colombo 7"), ("Colts / Havelock Park", "Colombo 5"), ("Police Park", "Colombo 5"), ("BRC ground", "Colombo 5"),
    ("NCC ground", "Colombo 7"), ("Moors ground", "Colombo 2"), ("P. Sara Oval", "Colombo 8"), ("Bloomfield ground", "Colombo 7"),
    ("Welagedara Stadium", "Kurunegala"), ("Surrey Village ground", "Maggona"), ("Panadura Esplanade", "Panadura"),
    ("De Soysa (Moratuwa) Stadium", "Moratuwa"), ("Army ground", "Panagoda"), ("Army ground", "Dombagoda"),
    ("Salawa Army ground", "Kosgama"), ("Air Force ground", "Katunayake"),
]

idx = build_index()
PLACE = {"Panagoda": "colombo"}   # the Army's Panagoda is by Homagama; Badulla has one too
allp = build_all()
rows, miss = [], []
for name, town, kind in [(n, t, k) for n, t, k in CLUBS] + [(n, t, "ground") for n, t in GROUNDS]:
    if town.startswith("Colombo "):                       # an area of Colombo, e.g. "Borella (Colombo 8)"
        ar = colombo_area(allp, int(town.split()[1]))
        rows.append([name, ar[0], ar[1], round(ar[2], 4), round(ar[3], 4), kind]); continue
    p = next((x for x in allp.get(fold(town), []) if x[3] == PLACE.get(town)), None) or idx.get(fold(town))
    if not p: miss.append((name, town)); continue
    rows.append([name, p[0], p[3], round(p[5], 4), round(p[6], 4), kind])
rows = [[*r[:5], k[5]] for r, k in zip(apply_fixes([[f"{i}", *r[1:5], "school"] for i, r in enumerate(rows)]), rows) for r in [[k[0], *r[1:]]]]
(ROOT / "site/data/clubs.json").write_text(json.dumps({"source": "Sri Lanka Cricket club tournament pages (srilankacricket.lk), 14 Dec 2026",
    "fields": ["club or ground", "town", "district", "lat", "lon", "kind"], "rows": rows}, ensure_ascii=False, separators=(",", ":")))
print(len(rows), "rows; unmatched:", miss)
