"""The place finder keeps its corrections when the source lists are refreshed."""
import json

import pandas as pd

from lankaweather.config import ROOT
from lankaweather.gazetteer import FIELDS, FIXES_CSV, _finish, tidy

ROWS = json.loads((ROOT / "site" / "data" / "gazetteer.json").read_text())["rows"]


def test_no_old_mistake_is_left():
    fixes = pd.read_csv(FIXES_CSV, dtype=str, keep_default_na=False)
    left = {(f.list, f.district, f.name, f.field, f.old) for f in fixes.itertuples() if f.old and f.field in ("si", "ta")}
    here = {(r[7] if len(r) > 7 else "p", r[3], r[0], k, r[FIELDS[k]]) for r in ROWS for k in ("si", "ta")}
    assert not left & here


def test_thudella_north_is_north():
    t = {r[0]: r for r in ROWS if r[3] == "gampaha" and r[0].startswith("Thudella ")}
    assert t["Thudella North"][5] > t["Thudella South"][5]
    assert "උතුර" in t["Thudella North"][1] and "දකුණ" in t["Thudella South"][1]


def test_a_fix_stops_once_the_source_is_corrected():
    row = ["Thudella North", "තුඩැල්ල උතුර", "", "gampaha", "", 7.09, 79.89, "g"]
    assert tidy([list(row)]) == [row]


def test_cut_words():
    assert _finish("Dankotuwa Pahala East", "දන්කොටුව පහළගම නැගෙන") == "දන්කොටුව පහළගම නැගෙනහිර"
    assert _finish("Moor Street", "මූර් වීදිය දකු") == "මූර් වීදිය දකු"


def test_colombo_places_are_in_colombo():
    at = {(r[0], r[3]) for r in ROWS}
    for name in ("Grandpass", "Angoda", "Mulleriyawa", "Mattakkuliya", "Colombo 15"):
        assert (name, "colombo") in at and (name, "gampaha") not in at
    assert ("Pugoda", "gampaha") in at


def test_towns_that_sat_on_their_district_capital():
    at = {(r[0], r[3]): r for r in ROWS if len(r) == 7}
    for name, district, lat, lon in (("Bibile", "monaragala", 7.160, 81.225), ("Kalpitiya", "puttalam", 8.237, 79.766),
                                     ("Hasalaka", "kandy", 7.352, 80.951), ("Kahawatta", "ratnapura", 6.576, 80.575),
                                     ("Thimbirigaskatuwa", "gampaha", 7.228, 79.869)):
        assert abs(at[name, district][5] - lat) < 0.03 and abs(at[name, district][6] - lon) < 0.03


def test_official_names_are_used():
    assert sum(1 for r in ROWS if r[2]) > 14000 and sum(1 for r in ROWS if r[1]) > 15000
    one = lambda name, district: next(r for r in ROWS if r[0] == name and r[3] == district)
    assert one("Galudupita", "gampaha")[1] == "ගල්උඩුපිට" and one("Kivulpana", "kegalle")[1] == "කිවුල්පන"
    assert one("Udammita South", "gampaha")[2] == "உடம்மிட தெற்கு"
    n, s = one("Magalkanda North", "kalutara"), one("Magalkanda South", "kalutara")
    assert "උතුර" in n[1] and "දකුණ" in s[1]


def test_postal_towns_are_not_on_a_namesake():
    """30 Dec 2026 check of every pin against the official village list and the postcodes: these sat on another village
    with the same name, some of them in another province."""
    rows = {(r[0], r[4]): r for r in json.loads((ROOT / "site" / "data" / "gazetteer.json").read_text())["rows"] if len(r) < 8}
    for name, code, district, lat, lon in (("Hakmana", "81300", "matara", 6.08, 80.65), ("Rathgama", "80260", "galle", 6.09, 80.14),
                                           ("Kalkudah", "30410", "batticaloa", 7.92, 81.56), ("Hettimulla", "71210", "kegalle", 7.21, 80.36),
                                           ("Panadura", "12500", "kalutara", 6.71, 79.90)):
        r = rows[name, code]
        assert r[3] == district and abs(r[5] - lat) < 0.02 and abs(r[6] - lon) < 0.02, r


def test_schools_are_in_the_right_town():
    """Checked against the Ministry of Education's list on 30 Dec 2026 (config/school_fixes.csv)."""
    rows = {(r[0], r[1]): r for r in json.loads((ROOT / "site" / "data" / "schools.json").read_text())["rows"]}
    for f in pd.read_csv(ROOT / "config" / "school_fixes.csv", dtype=str, keep_default_na=False).itertuples():
        got = [r for (n, t), r in rows.items() if t == f.new_town and (f.school in ("*", n) or len(r) > 6 and f.school in r[6].split(", "))]
        assert got and all(abs(r[3] - float(f.lat)) < 0.001 and r[2] == f.new_district for r in got if f.school != "*" or r[2] == f.new_district), f


def test_no_place_is_listed_twice():
    from lankaweather.build_site import one_of_each
    rows = json.loads((ROOT / "site/data/gazetteer.json").read_text(encoding="utf-8"))["rows"]
    assert len(one_of_each([list(r) for r in rows])) == len(rows)


def test_the_known_town_is_marked():
    g = json.loads((ROOT / "site/data/gazetteer.json").read_text(encoding="utf-8"))
    known = {(g["rows"][i][0], g["rows"][i][3]) for i in g["towns"]}
    assert ("Ambalangoda", "galle") in known and ("Ambalangoda", "colombo") not in known
