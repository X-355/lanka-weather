"""Landslide test v2: district-level truth, exactly as RULES.md ("Truth: DMC situation reports").

Readers (as the rules name them):
- rows that carry their own date (layout before 5 Aug 2026): reader v2.2's output,
  data/landslide_events/dmc_sitrep_incidents_v2.csv (re-run parse_sitreps_v2.py first when new reports arrive);
- district summary rows (layout since 5 Aug 2026): the summary-row reader of
  experiments/landslide_area/correction_2026/fix_truth.py (its functions are imported, not copied).

How reader v2.2's flags are used at district level (the rules say "as in Part A"):
- risk_only = 1: never an incident;
- the district is the row's district, else its block's district (cand_district); neither: district unreadable;
- no date (no date on or near the row, or a tie): date unreadable;
- note "no_counts" (a landslide-type word with no numbers after it): not a confirmed incident, as in Part A,
  so that district-day is *unknown* (not 1);
- notes "ds_tie" / "unknown_ds" only concern the DS division, which v2 does not need: such rows count.

Output (one row per prone district and day): data/landslide_events/v2_district_truth.csv with
  date, district, label (1 landslide unit, 0 none, -1 unknown), window (id shared by the days of a 2–3 day window,
  blank otherwise), ref_label, ref_window (the same for the "landslides and rock falls only" reference).
"""
from __future__ import annotations

import csv
import importlib.util
import os
import re
import tarfile
import tempfile
from collections import defaultdict
from datetime import date, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PRONE = ("Badulla", "Colombo", "Galle", "Gampaha", "Kalutara", "Kandy", "Kegalle", "Kurunegala", "Matale", "Matara",
         "Monaragala", "Nuwara Eliya", "Ratnapura")
REF_KINDS = ("landslide", "rockfall", "earthslip")
REF_WORDS = re.compile(r"landslide|land slide|earth\s*slip|rock\s*fall", re.I)
OUT = f"{ROOT}/data/landslide_events/v2_district_truth.csv"
START = date(2018, 1, 1)

_spec = importlib.util.spec_from_file_location(
    "fix_truth", f"{ROOT}/experiments/landslide_area/correction_2026/fix_truth.py")
fx = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(fx)


def key(name: str) -> str:
    return name.lower().replace(" ", "_")


def report_dates() -> dict:
    return {os.path.basename(r["pdf_url"]).rsplit(".", 1)[0]: date.fromisoformat(r["date"][:10])
            for r in csv.DictReader(open(f"{ROOT}/data/landslide_warnings/dmc_sitrep_index.csv"))}


FULL = re.compile(r"(20\d\d)\.(\d{1,2})\.(\d{1,2})((?:\s*[-/,&]\s*\d{1,2}(?:\.\d{1,2})?(?![\d.]))*)")


def row_dates(line: str) -> set | None:
    """All dates a row's own line gives, ranges filled ("2025.01.16-21" -> 16..21; "2018.09.29/10.05" -> 29 Sep and
    5 Oct; "2021.11.14/15/16" -> 14, 15, 16). None if the line has no full date or an impossible one."""
    out = set()
    for y, m, d, tail in FULL.findall(line):
        try:
            cur = date(int(y), int(m), int(d))
        except ValueError:
            return None
        out.add(cur)
        for sep, part in re.findall(r"\s*([-/,&])\s*(\d{1,2}(?:\.\d{1,2})?)", tail):
            try:
                nxt = (date(cur.year, int(part.split(".")[0]), int(part.split(".")[1])) if "." in part
                       else date(cur.year, cur.month, int(part)))
            except ValueError:
                return None
            if nxt < cur:                                            # "28/02" style roll-over is not expected; skip
                continue
            if sep == "-":
                out.update(cur + timedelta(days=k) for k in range((nxt - cur).days + 1))
            else:
                out.add(nxt)
            cur = nxt
    return out or None


SUMFULL = re.compile(r"(20\d\d)\.(\d{1,2})\.(\d{1,2})"
                     r"((?:[ \t]*[-/,&][ \t]*(?:20\d\d\.\d{1,2}\.\d{1,2}|\d{1,2}\.\d{1,2}|\d{1,2})(?![\d.]))*)")
DANGLING = re.compile(r"(20\d\d\.\d{1,2}\.\d{1,2})[ \t]*-[ \t]*$")


def _d(tok: str, base: date) -> date:
    parts = [int(x) for x in tok.split(".")]
    if len(parts) == 3:
        return date(*parts)
    if len(parts) == 2:
        return date(base.year, parts[0], parts[1])
    return date(base.year, base.month, parts[0])


def summary_dates(block: str) -> set:
    """Dates of a district summary row (fixed after the 21 Dec reader check): ranges may cross a month
    ("2026.09.18-10.22"), give a full end date ("2026.08.01 - 2026.08.06"), or break across lines with the dash at
    the end of one line and the end date on a later line. Lists ("/", ",", "&") add single days; "-" fills a range."""
    out = set()
    lines = block.splitlines()
    for n, line in enumerate(lines):
        for y, m, d, tail in SUMFULL.findall(line):
            try:
                cur = date(int(y), int(m), int(d))
            except ValueError:
                continue
            out.add(cur)
            for sep, tok in re.findall(r"[ \t]*([-/,&])[ \t]*(20\d\d\.\d{1,2}\.\d{1,2}|\d{1,2}\.\d{1,2}|\d{1,2})", tail):
                try:
                    nxt = _d(tok, cur)
                except ValueError:
                    break
                if nxt < cur:
                    break
                if sep == "-":
                    out.update(cur + timedelta(days=k) for k in range((nxt - cur).days + 1))
                else:
                    out.add(nxt)
                cur = nxt
        m = DANGLING.search(line)
        if m:                                                        # "2026.08.01 -" ... end date on a later line
            start = _d(m.group(1), date(2000, 1, 1))
            for later in lines[n + 1:]:
                e = re.search(r"20\d\d\.\d{1,2}\.\d{1,2}", later)
                if e:
                    try:
                        end = _d(e.group(0), start)
                    except ValueError:
                        break
                    if end >= start:
                        out.update(start + timedelta(days=k) for k in range((end - start).days + 1))
                    break
    return out


HAZWORD = re.compile(r"(?i)\b(flood|flash|heavy|rain|high|wind|winds|land|slide|landslides?|risk|riak|rsik|warning|watch|"
                     r"threat|cutting|cuttings|fail\w*|fal\w*|tree|trees|lightning|drought|rock|rocks|fall|earth|slip|"
                     r"slope|wall|collap\w*|drown\w*|storm|subsidence|mini)\b")


def hazard_text(block: str) -> str:
    """The hazard cell of a summary row, which DMC wraps over several lines with other columns in between:
    only hazard words are kept, in order, so "Flood /Landslide" ... "Risk" reads as "Flood Landslide Risk"
    (fixed after the 21 Dec re-check: a wrapped "Landslide Risk" must not count as a landslide)."""
    return " ".join(m.group(0) for m in HAZWORD.finditer(block))


def summary_slide(block: str, ref: bool) -> bool:
    hz = fx.RISK.sub(" ", hazard_text(block))
    return bool((REF_WORDS if ref else fx.SLIDE).search(hz))


def dated_rows(ref: bool):
    """Reader v2.2 rows -> (pos days, unknown days, multi-day rows) for main (ref=False) or reference truth.
    A row whose own line gives several dates is not a single landslide day: it goes to the multi-day list and is
    handled like a summary-row episode (2–3 days a window, longer unknown), as RULES.md says for ranges."""
    idx = report_dates()
    pos, unk, multi = set(), set(), []
    named = defaultdict(set)
    unreadable = []
    for r in csv.DictReader(open(f"{ROOT}/data/landslide_events/dmc_sitrep_incidents_v2.csv", encoding="utf-8")):
        dist = r["district"] or r["cand_district"]
        if dist in PRONE:
            named[r["report"]].add(dist)
        if r["risk_only"] != "0":
            continue
        if ref and not any(k in r["kind"] for k in REF_KINDS):
            continue
        try:
            known = date.fromisoformat(r["incident_date"]) if r["incident_date"] else None
        except ValueError:
            known = None                                             # an impossible date (e.g. month 13): unreadable
        if known:
            days = [known]
        elif r["report"] in idx:
            rd = idx[r["report"]]
            days = [rd - timedelta(days=k) for k in range(0, 4)]      # date unreadable: report date and 3 days before
        else:
            continue
        if not dist:
            unreadable.append((r["report"], days))
            continue
        if dist not in PRONE:
            continue
        sure = known is not None and r["note"] != "no_counts"
        own = row_dates(r["line"]) if known else None
        if sure and own and len(own) > 1 and known in own:
            multi.append((dist, own))
            continue
        for d in days:
            (pos if sure else unk).add((d, dist))
    for rep, days in unreadable:                                     # district unreadable: every prone district named
        for dist in named.get(rep, ()):
            for d in days:
                unk.add((d, dist))
    return pos, unk, multi


def episodes(ref: bool):
    """Summary-row episodes: (district, start) -> set of dates of the widest range seen."""
    tmp = tempfile.mkdtemp()
    with tarfile.open(f"{ROOT}/data/landslide_warnings/text/dmc_text_extracted.tgz") as t:
        t.extractall(tmp, filter="data")
    srdir = os.path.join(tmp, "txt", "sr")
    eps = {}
    for fn in sorted(os.listdir(srdir)):
        text = open(os.path.join(srdir, fn), errors="ignore").read()
        if not fx.SUMMARY.search(text):
            continue
        for b in fx.END.split(text):
            if not fx.SUMMARY.search(b):
                continue
            if not summary_slide(b, ref):
                continue
            dist, days = fx.district_of(b), summary_dates(b)
            if dist is None or not days or dist not in PRONE:
                continue
            k = (dist, min(days))
            span = (max(days) - min(days)).days + 1
            if k not in eps or span > eps[k][0]:
                eps[k] = (span, {min(days) + timedelta(days=i) for i in range(span)})
    return {k: v[1] for k, v in eps.items()}


def build(ref: bool, end: date):
    pos, unk, multi = dated_rows(ref)
    eps = episodes(ref)
    for dist, days in multi:                                         # multi-date rows join the episodes
        k = (dist, min(days))
        span = (max(days) - min(days)).days + 1
        full = {min(days) + timedelta(days=i) for i in range(span)}
        if k not in eps or len(full) > len(eps[k]):
            eps[k] = full
    lab, win = {}, {}
    for d, dist in unk:
        lab[(d, dist)] = -1
    for d, dist in pos:                                              # rule 1 beats unknown from other rows
        lab[(d, dist)] = 1
    singles = {k for k, v in lab.items() if v == 1}
    taken = defaultdict(set)                                         # days already in a window, per district
    for (dist, start), days in sorted(eps.items(), key=lambda z: (z[0][1], z[0][0])):
        n = len(days)
        if n == 1:
            d = next(iter(days))
            lab[(d, dist)] = 1
            singles.add((d, dist))
            continue
        hit = any((d, dist) in singles for d in days)
        if n <= 3 and not hit and not (days & taken[dist]):
            wid = f"{dist[:3].upper()}{start:%Y%m%d}"
            for d in days:
                lab[(d, dist)] = 1
                win[(d, dist)] = wid
            taken[dist] |= days
        else:                                                        # > 3 days, overlaps a window, or holds a day
            for d in days:
                if (d, dist) not in singles and (d, dist) not in win:
                    lab[(d, dist)] = -1
    return lab, win


def main(end: date | None = None):
    idx = report_dates()
    end = end or max(idx.values())
    main_lab, main_win = build(False, end)
    ref_lab, ref_win = build(True, end)
    n = defaultdict(int)
    with open(OUT, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["date", "district", "label", "window", "ref_label", "ref_window"])
        d = START
        while d <= end:
            for dist in PRONE:
                k = (d, dist)
                a, b = main_lab.get(k, 0), ref_lab.get(k, 0)
                w.writerow([d.isoformat(), key(dist), a, main_win.get(k, ""), b, ref_win.get(k, "")])
                n[(d.year, a)] += 1
            d += timedelta(days=1)
    units = defaultdict(int)
    seen = set()
    for k, v in main_lab.items():
        if v == 1 and START <= k[0] <= end:
            u = main_win.get(k) or k
            if u not in seen:
                seen.add(u)
                units[k[0].year] += 1
    print("landslide units per year:", dict(sorted(units.items())))
    print("unknown district-days per year:", {y: n[(y, -1)] for y in sorted({k[0] for k in n})})
    print("windows:", len(set(main_win.values())), "| reference windows:", len(set(ref_win.values())))


if __name__ == "__main__":
    main()
