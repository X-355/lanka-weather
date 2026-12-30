"""Official names of Sri Lanka's Grama Niladhari divisions and their villages in Sinhala, Tamil and English, from the
Ministry of Home Affairs' LIFe code lists (http://www.moha.gov.lk:8090/lifecode). The LIFe code 1-2-21-055 is the same
number as the pcode LK1221055 of the boundary data, so every name lands on its own division.

The site is a small public server: one request at a time, with a pause, and the result is kept in config/."""
from __future__ import annotations

import csv
import html
import json
import logging
import re
import time

import requests

from .config import ROOT

BASE = "http://www.moha.gov.lk:8090/lifecode/"
GN_OUT, VILLAGE_OUT = ROOT / "config" / "moha_gn.csv", ROOT / "config" / "moha_villages.csv"
log = logging.getLogger(__name__)
S = requests.Session()
S.headers["User-Agent"] = "lanka-weather/0.1 (+https://github.com/X-355/lanka-weather)"
CODE = re.compile(r"^(\d)-(\d)-(\d\d)-(\d{3})$")


def _post(path: str, **data) -> str:
    for i in range(4):
        try:
            r = S.post(BASE + path, data=data, timeout=90)
            r.raise_for_status()
            time.sleep(1.0)
            return r.content.decode("utf-8", "replace")
        except requests.RequestException as e:
            log.warning("%s %s: %s", path, data, e)
            time.sleep(10 * (i + 1))
    raise RuntimeError(f"no answer from {path} {data}")


def _options(action: str, query: str) -> list[tuple[str, str]]:
    out = json.loads(_post("views/fetch.php", action=action, query=query))["output"]
    return re.findall(r'value="(\d+)">([^<]+)', out)


def clean(s: str) -> str:
    """Text of a table cell: no tags, no invisible marks except a joiner after a Sinhala hal kirima."""
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    s = re.sub("[\u200b\u200c\u200e\u200f\ufeff\u00ad]", "", s)
    s = re.sub("(?<!\u0dca)\u200d", "", s)
    return re.sub(r"\s+", " ", s).strip()


def _rows(page: str) -> list[list[str]]:
    return [[clean(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.S | re.I)]
            for tr in re.findall(r"<tr[^>]*>(.*?)(?=<tr|</table|$)", page, re.S | re.I)]


def pcode(life: str) -> str | None:
    m = CODE.match(life)
    return "LK" + "".join(m.groups()) if m else None


def fetch() -> dict:
    page = S.get(BASE + "village_list", timeout=90).text
    provinces = re.findall(r'<option value="(\d+)"', page[page.index('id="province"'):page.index('id="district"')])
    gn, villages = {}, []
    for p in provinces:
        for d, dname in _options("province", p):
            n = 0
            for r in _rows(_post("views/rpt_gn_list.php", district=d, province=p)):
                if len(r) >= 5 and pcode(r[0]):
                    gn[pcode(r[0])] = [pcode(r[0]), r[4], r[2], r[3]]
                    n += 1
            log.info("%s: %d divisions", dname, n)
            for ds, dsname in _options("district", d):
                got = {}
                for lang, path in (("en", "views"), ("si", "sinhala"), ("ta", "tamil")):
                    got[lang] = [r for r in _rows(_post(f"{path}/rpt_village_list.php", district=d, province=p, ds=ds)) if len(r) >= 4 and pcode(r[1])]
                # the three lists come in the same order; keep the translations only where that is certain
                same = lambda a: len(a) == len(got["en"]) and all(x[1] == y[1] for x, y in zip(a, got["en"]))
                for i, r in enumerate(got["en"]):
                    villages.append([pcode(r[1]), r[3], got["si"][i][3] if same(got["si"]) else "", got["ta"][i][3] if same(got["ta"]) else ""])
                if not (same(got["si"]) and same(got["ta"])):
                    log.warning("%s: lists differ (%d, %d, %d)", dsname, *(len(got[k]) for k in ("en", "si", "ta")))
    if len(gn) < 13000:
        raise RuntimeError(f"only {len(gn)} divisions: refusing to save")
    for out, head, rows in ((GN_OUT, ["pcode", "name", "name_si", "name_ta"], sorted(gn.values())),
                            (VILLAGE_OUT, ["pcode", "village", "village_si", "village_ta"], sorted(villages))):
        with open(out, "w", newline="", encoding="utf-8") as f:
            csv.writer(f, lineterminator="\n").writerows([head, *rows])
    return {"divisions": len(gn), "villages": len(villages)}
