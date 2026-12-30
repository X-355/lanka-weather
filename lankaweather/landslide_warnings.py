"""The newest official landslide warning (National Building Research Institute, published by the Disaster Management
Centre), for the site. Nothing is reworded or guessed: the site names areas only when two separate readings of the PDF
agree on every one of them; otherwise it only says that there is a report, when it was issued, and links to it.

    python -m lankaweather.landslide_warnings            read the newest report, write site/data/landslide_warning.json
    python -m lankaweather.landslide_warnings --test 2026   read every report of a year and print how it went
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import re
import time
from datetime import datetime, timedelta, timezone

import requests

from .config import ROOT

OUT = ROOT / "site" / "data" / "landslide_warning.json"
LIST = "https://www.dmc.gov.lk/index.php?option=com_dmcreports&view=reports&Itemid=276&report_type_id=5&lang=en"
BASE = "https://www.dmc.gov.lk"
SLT = timezone(timedelta(hours=5, minutes=30))
ROW = re.compile(r"<tr[^>]*>\s*<td>\s*([^<]*?)\s*</td>\s*<td>\s*(\d{4}-\d{2}-\d{2})\s*</td>\s*<td>\s*(\d{1,2}:\d{2})\s*</td>"
                 r".*?href=\"(/images/dmcreports/[^\"]+\.pdf)\"", re.S | re.I)
WHEN = r"(\d{1,2})[:.]?\s*(\d{2})\s*h(?:ou)?rs?\.?\s*(?:on)?\s*(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(20\d\d)"
VALID = re.compile(r"From\s*" + WHEN + r"\s*To\s*" + WHEN, re.I)
MID = re.compile(r"Message\s*ID\s*:?\s*(LEWM[-\w:]+)", re.I)
UA = {"User-Agent": "Sri Lanka Weather Lab (github.com/X-355/lanka-weather)"}

norm = lambda s: re.sub(r"[^a-z]", "", (s or "").lower())
# words of the table that are not places
FILL = re.compile(r"divisional\s+secretariat(?:e)?s?|divisions?\s*\(s\)|division\s*s?\b|\(?\bdsds?\b\)?|surrounding\s+areas?|\(s\)", re.I)
# the reports' other spellings of division names
ALSO = {"ambangangakorale": "Ambanganga", "laggalapallegama": "Laggala", "bibila": "Bibile", "kandyfourgravets": "Gangawata Korale",
        "gangawatakorale": "Gangawata Korale", "haliela": "Hali-Ela", "uvaparanagama": "Uvaparanagama",
        "kotmaleeast": "Kothmale East", "kotmalewest": "Kothmale West", "talawakele": "Thalawakele", "thalawalele": "Thalawakele", "udadumbara": "Ududumbara", "ambagamuwa": "Ambagamuwa Korale"}
DIST_ALSO = {"moneragala": "Monaragala", "rathnapura": "Ratnapura", "kurunagala": "Kurunegala", "nuwaraeliya": "Nuwara Eliya",
             "kaluthara": "Kalutara", "hambanthota": "Hambantota", "mathale": "Matale", "mathara": "Matara"}


def divisions() -> tuple[dict, dict]:
    rows = list(csv.DictReader(open(ROOT / "config" / "ds_divisions.csv", encoding="utf-8")))
    by = {}
    for r in rows:
        by.setdefault(norm(r["adm3_name"]), []).append(r)
    for k, v in ALSO.items():
        by.setdefault(k, by[norm(v)])
    return by, {norm(r["adm2_name"]): r["adm2_name"] for r in rows} | DIST_ALSO


DS, DIST = divisions()


def _close(k: str, pool: list[str]) -> str | None:
    """The one name spelled almost like this (Kandeketiya, Kandaketiya). None when two names are possible."""
    import difflib
    m = difflib.get_close_matches(k, pool, n=2, cutoff=0.85)
    return m[0] if len(m) == 1 or (len(m) == 2 and difflib.SequenceMatcher(None, k, m[0]).ratio()
                                   - difflib.SequenceMatcher(None, k, m[1]).ratio() > 0.06) else None


def places(cell: str, district: str) -> tuple[list[dict], list[str]]:
    """The divisions named in a cell of one district, and the words that could not be placed."""
    got, left = [], []
    t = re.sub(r"[*↑↓•\uf000-\uf0ff]", " ", re.sub(r"[_\s]+", " ", cell or ""))
    t = FILL.sub(" , ", t)
    own = [k for k, v in DS.items() if any(r["adm2_name"] == district for r in v)]
    for part in re.split(r"[,;/&]|\band\b|\bor\b", t, flags=re.I):
        k = norm(part)
        if len(k) < 3:
            continue
        k = k if k in own else _close(k, own)
        if k is None:
            left.append(part.strip())
            continue
        r = next(r for r in DS[k] if r["adm2_name"] == district)
        if r not in got:
            got.append(r)
    return got, left


def by_table(pdf) -> dict | None:
    """First reading: the ruled table. {(district, division code): level}, or None if anything in it is not understood."""
    rows, cols = [], None
    for page in pdf.pages:
        for table in page.extract_tables():
            for row in table:
                cells = [re.sub(r"\s+", " ", c or "").strip() for c in row]
                heads = {int(m[1]): i for i, c in enumerate(cells) if (m := re.match(r"Level\s*([123])\b", c, re.I))}
                if len(heads) == 3:
                    if cols and cols != heads:
                        return None
                    cols = heads
                    continue
                if not cols or not any(cells):
                    continue
                if re.match(r"(Special )?Note\b|\*\s*newly", cells[0], re.I):
                    return _levels(rows, cols)
                if len(cells) <= max(cols.values()):
                    return None
                rows.append(cells)
    return None   # the note that ends every table was not found: part of it may be missing


def _levels(rows: list[list[str]], cols: dict) -> dict | None:
    out, first = {}, min(cols.values())
    names = [DIST.get(norm(" ".join(c[:first]))) for c in rows]
    for n, cells in enumerate(rows):
        d = names[n]
        if d is None and norm(" ".join(cells[:first])):
            return None   # a district we do not know
        # a row cut by the end of a page has its district name on one side only
        around = [d] if d else [x for x in (names[n - 1] if n else None, names[n + 1] if n + 1 < len(names) else None) if x]
        for level, i in cols.items():
            if not norm(FILL.sub(" ", re.sub(r"\band\b", " ", cells[i]))):
                continue
            tries = [(x, *places(cells[i], x)) for x in around]
            good = [(x, got) for x, got, left in tries if got and not left]
            if len(good) != 1:
                return None
            for r in good[0][1]:
                if out.setdefault((good[0][0], r["adm3_pcode"]), level) != level:
                    return None
    return out


def by_words(pdf) -> dict | None:
    """Second reading, without the table's lines: every word by its place on the page, under the nearest heading."""
    out, heads, words = {}, None, []
    for n, page in enumerate(pdf.pages):
        ws = page.extract_words(use_text_flow=False, keep_blank_chars=False, x_tolerance=1.5)
        if heads is None:
            for i, w in enumerate(ws):
                line = sorted((v for v in ws if abs(v["top"] - w["top"]) < 14), key=lambda v: v["x0"])
                lv = [v for v in line if v["text"].lower() == "level"]
                if w["text"].lower() == "level" and len(lv) == 3:
                    heads = (n, max(v["bottom"] for v in lv), [v["x0"] for v in lv])
                    break
        if heads is None:
            continue
        stop = next((w["top"] for w in ws if re.match(r"Note:?$|\*newly", w["text"]) and (n > heads[0] or w["top"] > heads[1])), 1e9)
        words += [(n, w) for w in ws if (n > heads[0] or w["top"] > heads[1]) and w["top"] < stop]
        if stop < 1e9:   # the note that ends the table
            break
    else:
        return None
    # column edges: the lines drawn between the headings, or half-way
    names = {}
    text = [[], [], []]
    page = pdf.pages[heads[0]]
    xs = sorted({round(l["x0"]) for l in page.lines if abs(l["x0"] - l["x1"]) < 1} |
                {round(r["x0"]) for r in page.rects if r["width"] < 2} | {round(r["x1"]) for r in page.rects} | {round(r["x0"]) for r in page.rects})
    edge = [max([x for x in xs if x <= h + 1], default=h - 30) for h in heads[2]]
    if not edge[0] < edge[1] < edge[2]:
        return None
    for n, w in words:
        mid = (w["x0"] + w["x1"]) / 2
        if mid < edge[0]:
            continue
        text[2 if mid >= edge[2] else 1 if mid >= edge[1] else 0].append((n, round(w["top"]), w["x0"], w["text"]))
    keys = list(DS)
    for level, ws in enumerate(text, 1):
        t = " ".join(x[3] for x in sorted(ws, key=lambda x: (x[0], x[1] // 4, x[2])))
        t = FILL.sub(" , ", re.sub(r"[*↑↓•\uf000-\uf0ff]", " ", re.sub(r"[_\s]+", " ", t)))
        for part in re.split(r"[,;/&]|\band\b|\bor\b", t, flags=re.I):
            k = norm(part)
            if len(k) < 3:
                continue
            k = k if k in DS else _close(k, keys)
            if k is None or len(DS[k]) != 1:
                return None
            r = DS[k][0]
            names[(r["adm2_name"], r["adm3_pcode"])] = level
    return names


def read(blob: bytes) -> dict:
    """What a report says. "areas" is there only when both readings agree."""
    import pdfplumber
    with pdfplumber.open(io.BytesIO(blob)) as pdf:
        text = "\n".join(p.extract_text() or "" for p in pdf.pages)
        r = {"id": (m := MID.search(text)) and m[1], "from": None, "to": None, "areas": None, "why": ""}
        if (m := VALID.search(re.sub(r"\s+", " ", text))):
            g = [int(x) for x in m.groups()]
            try:
                a, b = (datetime(y, mo, d, tzinfo=SLT) + timedelta(hours=h, minutes=mi) for h, mi, d, mo, y in (g[:5], g[5:]))
                if timedelta(0) < b - a <= timedelta(hours=72):
                    r["from"], r["to"] = a.isoformat(timespec="minutes"), b.isoformat(timespec="minutes")
            except ValueError:
                pass
        try:
            one, two = by_table(pdf), by_words(pdf)
        except Exception as e:   # an unusual file: the link is shown instead
            r["why"] = f"{type(e).__name__}: {e}"[:120]
            return r
    if not one or one != two or not r["to"]:
        r["why"] = "no dates" if one and one == two else "table not read" if not one else "words not read" if not two else \
            f"readings differ: {sorted(set(one.items()) ^ set(two.items()))[:4]}"
        return r
    row = {x["adm3_pcode"]: x for v in DS.values() for x in v}
    tree = {}
    for (d, code), level in one.items():
        tree.setdefault(level, {}).setdefault(d, []).append([row[code]["adm3_name"], row[code]["adm3_name1"], row[code]["adm3_name2"]])
    r["areas"] = [{"level": lv, "districts": [{"name": d, "divisions": sorted(v)} for d, v in sorted(tree[lv].items())]} for lv in sorted(tree, reverse=True)]
    return r


def fetch(url: str, tries: int = 6) -> requests.Response:
    """The Centre's site is sometimes out of reach for a moment (30 Dec 2026): try for about 4 minutes before giving up."""
    for n in range(tries):
        try:
            r = requests.get(url, timeout=60, headers=UA)
            r.raise_for_status()
            return r
        except requests.RequestException as e:
            if n == tries - 1:
                raise
            print(f"try {n + 1}: {type(e).__name__}; again soon", flush=True)
            time.sleep(10 * 2 ** min(n, 3))


def newest(html: str) -> list[dict]:
    out = [{"title": t, "listed": f"{d}T{int(h.split(':')[0]):02d}:{h.split(':')[1]}+05:30", "url": BASE + u} for t, d, h, u in ROW.findall(html)]
    return sorted(out, key=lambda r: r["listed"], reverse=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--test", metavar="YEAR")
    a = ap.parse_args()
    if a.test:
        return test(a.test)
    html = fetch(LIST)
    rows = newest(html.text)
    if not rows:
        raise SystemExit("the list of warnings could not be read; nothing changed")
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    top = rows[0]
    if old.get("url") == top["url"] and old.get("areas"):
        print("already read:", top["url"])
        return
    pdf = fetch(top["url"])
    new = {"source": "National Building Research Institute, published by the Disaster Management Centre (dmc.gov.lk)", **top, **read(pdf.content)}
    if new != old:
        OUT.write_text(json.dumps(new, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in new.items() if k != "areas"}), "| areas:", new["areas"] and [(x["level"], sum(len(d["divisions"]) for d in x["districts"])) for x in new["areas"]])


def test(year: str) -> None:
    import collections
    rows = [r for r in csv.DictReader(open(ROOT / "data" / "landslide_warnings" / "dmc_index.csv", encoding="utf-8")) if r["date"].startswith(year)]
    n = collections.Counter()
    for r in rows:
        try:
            q = requests.get(r["pdf_url"].replace("https://www.drrweb.dmc.gov.lk", BASE), timeout=60, headers=UA)
            q.raise_for_status()
            x = read(q.content)
        except Exception as e:
            x = {"areas": None, "why": f"{type(e).__name__} {e}"[:90], "to": None}
        n["read" if x["areas"] else "link only"] += 1
        n["dated" if x["to"] else "no dates"] += 1
        print(r["date"], r["time_slt"], r["pdf_url"].rsplit("/", 1)[1][-45:], "OK " + " ".join(f"L{a['level']}:" + "+".join(f"{d['name']}{len(d['divisions'])}" for d in a["districts"]) for a in x["areas"])
              if x["areas"] else "LINK ONLY: " + x["why"], flush=True)
    print(dict(n))


if __name__ == "__main__":
    main()
