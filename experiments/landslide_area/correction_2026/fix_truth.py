"""Correction found after the Part A result (21 Dec 2026, ~16:30 Sri Lanka time): see NOTE.md here.

From 5 Aug 2026 DMC's situation reports give one summary row per district ("10 DS Divisions", a combined hazard list,
a date range) instead of one row per DS division. Reader v2.2 dropped these rows, so their district-days were scored
as "no incident" (0) instead of "unknown" (-1), which Amendment 1 requires for an incident whose DS cannot be named.

This script applies Amendment 1 as written to those rows and nothing else: for every summary-layout report, each
district block whose hazard text names a landslide-type hazard (landslide, cutting failure, rock fall, earth slip,
slope failure) other than as a "risk" marks every DS of that district *unknown* on every date of its date range.
Confirmed incidents (1) are never changed. Writes truth_ds_day_corrected.csv.gz next to this file; the original
truth table is not touched.
"""
import csv, gzip, os, re, tarfile, tempfile
from datetime import date, timedelta
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
PRONE = ("Badulla", "Colombo", "Galle", "Gampaha", "Kalutara", "Kandy", "Kegalle", "Kurunegala", "Matale", "Matara",
         "Monaragala", "Nuwara Eliya", "Ratnapura")
SPELL = {"Rathnapura": "Ratnapura", "Kaluthara": "Kalutara", "Kurunagala": "Kurunegala", "Moneragala": "Monaragala",
         "Nuwaraeliya": "Nuwara Eliya", "N'Eliya": "Nuwara Eliya"}
NAMES = sorted(set(PRONE) | set(SPELL), key=len, reverse=True)
SLIDE = re.compile(r"landslide|land slide|cutting\s*fail|rock\s*fall|earth\s*slip|slope\s*fail", re.I)
RISK = re.compile(r"(landslide|land slide)\s*(risk|riak|rsik|warning|watch|threat)", re.I)
DATES = re.compile(r"(20\d\d)\.(\d\d)\.(\d\d)((?:\s*[-,&]\s*\d{1,2})*)")
SUMMARY = re.compile(r"\b\d{1,2}\s+DS\s+Divisions?\b", re.I)
END = re.compile(r"District\s+Total", re.I)


def block_dates(text):
    out = set()
    for y, m, d, tail in DATES.findall(text):
        y, m, d = int(y), int(m), int(d)
        try:
            first = date(y, m, d)
        except ValueError:
            continue
        out.add(first)
        prev = d
        for sep, num in re.findall(r"([-,&])\s*(\d{1,2})", tail):
            n = int(num)
            if sep == "-" and n > prev:
                out.update(date(y, m, k) for k in range(prev + 1, n + 1) if k <= 31 and _ok(y, m, k))
            elif _ok(y, m, n):
                out.add(date(y, m, n))
            prev = n
    return out


def _ok(y, m, d):
    try:
        date(y, m, d); return True
    except ValueError:
        return False


def district_of(text):
    hits = {SPELL.get(n, n) for n in NAMES if re.search(r"\b" + re.escape(n) + r"\b", text)}
    return hits.pop() if len(hits) == 1 else None     # none or several districts named: not guessed


def main():
    ds = [d for d in csv.DictReader(open(f"{ROOT}/config/ds_divisions.csv", encoding="utf-8")) if d["adm2_name"] in PRONE]
    byd = defaultdict(list)
    for d in ds:
        byd[d["adm2_name"]].append(d["adm3_pcode"])
    tmp = tempfile.mkdtemp()
    with tarfile.open(f"{ROOT}/data/landslide_warnings/text/dmc_text_extracted.tgz") as t:
        t.extractall(tmp, filter="data")
    srdir = os.path.join(tmp, "txt", "sr")
    unk, log = set(), []
    for fn in sorted(os.listdir(srdir)):
        text = open(os.path.join(srdir, fn), errors="ignore").read()
        if not SUMMARY.search(text):
            continue
        blocks = END.split(text)
        for b in blocks:
            if not SUMMARY.search(b):
                continue                      # only the district summary rows; other rows were read by v2.2
            hz = RISK.sub(" ", b)
            if not SLIDE.search(hz):
                continue
            dist = district_of(b)
            days = block_dates(b)
            if dist is None or not days:
                log.append((fn, dist or "?", "no district or no date: left as read"))
                continue
            for dd in days:
                for p in byd.get(dist, []):
                    unk.add((dd.isoformat(), p))
            log.append((fn, dist, ",".join(sorted(x.isoformat() for x in days))))
    src = f"{ROOT}/data/landslide_events/truth_ds_day.csv.gz"
    out = f"{HERE}/truth_ds_day_corrected.csv.gz"
    changed = defaultdict(int)
    with gzip.open(src, "rt") as f, gzip.open(out, "wt", newline="") as g:
        r, w = csv.reader(f), csv.writer(g)
        w.writerow(next(r))
        for d_, p, lab in r:
            if lab == "0" and (d_, p) in unk:
                lab = "-1"; changed["train" if d_ < "2023-01-01" else "test"] += 1
            w.writerow([d_, p, lab])
    with open(f"{HERE}/summary_rows.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["report", "district", "dates_or_note"]); w.writerows(log)
    print("summary blocks with landslide-type hazards:", sum(1 for x in log if "left as read" not in x[2]),
          "| DS-days changed 0 -> unknown:", dict(changed))


if __name__ == "__main__":
    main()
