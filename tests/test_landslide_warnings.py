"""The official landslide warning: names are placed exactly or not at all."""
import json

from lankaweather import landslide_warnings as L

NAMES = {1: 1, 2: 2, 3: 3}


def names(cell, district):
    got, left = L.places(cell, district)
    return sorted(r["adm3_name"] for r in got), left


def test_places_of_a_cell():
    assert names("↓ Ukuwela, * Laggala Pallegama, Ambanganga Korale and Matale Divisional Secretariat Division(s) (DSD) and surrounding areas.",
                 "Matale") == (["Ambanganga", "Laggala", "Matale", "Ukuwela"], [])
    assert names("Hali_Ela, Uva Paranagama and Kandaketiya", "Badulla") == (["Hali-Ela", "Kandeketiya", "Uvaparanagama"], [])
    assert names("Udadumbara, Medadumbara and Pathadumbara", "Kandy")[0] == ["Medadumbara", "Pathadumbara", "Ududumbara"]


def test_an_unclear_name_is_never_guessed():
    assert names("Kotmale", "Nuwara Eliya")[1] == ["Kotmale"]          # East or West?
    assert L._levels([["Nuwara Eliya", "Kotmale", "", ""]], NAMES) is None
    assert L._levels([["Atlantis", "Ella", "", ""]], NAMES) is None


def test_one_area_cannot_have_two_levels():
    assert L._levels([["Badulla", "Ella", "Ella", ""]], NAMES) is None


def test_a_row_cut_by_the_end_of_a_page():
    rows = [["Badulla", "Ella and", "", ""], ["", "Passara Divisional Secretariat Division(s)", "", ""], ["Kandy", "", "", "Minipe"]]
    out = L._levels(rows, NAMES)
    assert sorted(d for d, _ in out) == ["Badulla", "Badulla", "Kandy"]


def test_the_newest_report_comes_first():
    row = '<tr><td>{}</td><td>{}</td><td>{}</td><td><a href="/images/dmcreports/{}.pdf">Download</a></td></tr>'
    html = row.format("A", "2026-12-25", "12:00", "a") + row.format("B", "2026-12-26", "9:30", "b")
    assert [r["listed"] for r in L.newest(html)] == ["2026-12-26T09:30+05:30", "2026-12-25T12:00+05:30"]


def test_the_stored_file_is_complete():
    if L.OUT.exists():
        f = json.loads(L.OUT.read_text(encoding="utf-8"))
        assert f["url"].startswith("https://www.dmc.gov.lk/images/dmcreports/")
        assert f["areas"] is None or (f["from"] < f["to"] and all(d["divisions"] for a in f["areas"] for d in a["districts"]))


def test_it_tries_again(monkeypatch):
    calls = []

    class Good:
        def raise_for_status(self): pass

    def get(*a, **k):
        calls.append(1)
        if len(calls) < 3:
            raise L.requests.ConnectionError("no address")
        return Good()
    monkeypatch.setattr(L.requests, "get", get)
    monkeypatch.setattr(L.time, "sleep", lambda s: None)
    assert isinstance(L.fetch("x"), Good) and len(calls) == 3
