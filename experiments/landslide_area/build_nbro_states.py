"""NBRO warning level for every DS division (13 prone districts) and day, with three states (RULES.md):
level 0-3 = confirmed (0 = no warning), -1 = unknown (a report may be missing).

Issue time = the time in the message ID (LEWM-DD-MM-YYYY-HHMM-NN); NN = update number within a warning episode.
Each report lists every DS under warning nationwide, so a DS not listed in a counted report = no warning.
Main comparison: reports issued at or before 16:00 on D-1 whose validity overlaps day D.
Reference: the same up to 08:00 on D."""
import csv, os, re, sys, tarfile
from datetime import datetime, timedelta, date
from collections import defaultdict
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PRONE = ("Badulla", "Colombo", "Galle", "Gampaha", "Kalutara", "Kandy", "Kegalle", "Kurunegala", "Matale", "Matara",
         "Monaragala", "Nuwara Eliya", "Ratnapura")
DS = [d for d in csv.DictReader(open(f"{ROOT}/config/ds_divisions.csv", encoding="utf-8")) if d["adm2_name"] in PRONE]
MID = re.compile(r"LEWM-(\d{2})-(\d{2})-(\d{4})-(\d{2}):?(\d{2})-(\d+)")
idx = {os.path.basename(r["pdf_url"]).rsplit(".", 1)[0]: r for r in csv.DictReader(open(f"{ROOT}/data/landslide_warnings/dmc_index.csv"))}

W = list(csv.DictReader(open(f"{ROOT}/data/landslide_warnings/nbro_warning_levels.csv", encoding="utf-8")))
rep = {}
for w in W:
    r = rep.setdefault(w["report"], {"mid": w["message_id"], "vf": w["valid_from"], "vt": w["valid_to"], "lv": {}})
    r["lv"][w["ds_pcode"]] = max(int(w["level"]), r["lv"].get(w["ds_pcode"], 0))
reports, unknown_spans = [], []
for name, r in rep.items():
    m = MID.search(r["mid"])
    if m:
        dd, mm, yy, hh, mi, nn = m.groups()
        t = datetime(int(yy), int(mm), int(dd), int(hh), int(mi)); nn = int(nn)
    elif r["vf"]:
        t = datetime.fromisoformat(r["vf"]); nn = None
    else:
        continue
    vt = datetime.fromisoformat(r["vt"]) if r["vt"] else t + timedelta(hours=24)
    reports.append({"name": name, "t": t, "nn": nn, "vt": vt, "lv": r["lv"]})
# reports that could not be read at all: their 24 h are unknown
with tarfile.open(f"{ROOT}/data/landslide_warnings/text/dmc_text_extracted.tgz") as tf:
    names = [m.name.split("/")[-1][:-4] for m in tf.getmembers() if m.name.startswith("txt/lw/") and m.name.endswith(".txt")]
for n in names:
    if n in rep: continue
    ix = idx.get(n)
    if not ix: continue
    t = datetime.fromisoformat(f"{ix['date']} {ix['time_slt'] or '00:00'}")
    unknown_spans.append((t - timedelta(hours=12), t + timedelta(hours=36), "unreadable report " + n))
reports.sort(key=lambda r: r["t"])
# gaps in the update numbers
for a, b in zip(reports, reports[1:]):
    if b["nn"] is None or a["nn"] is None: continue
    if b["nn"] <= 1: continue                              # a new episode starts normally (numbered 00 or 01)
    if b["nn"] == a["nn"] + 1 or b["nn"] == a["nn"]: continue
    if b["nn"] > a["nn"] + 1:
        unknown_spans.append((a["t"], b["t"], f"update numbers skip {a['nn']}->{b['nn']}"))
    else:                                                  # restarts at >1 without an 01: earlier updates missing
        unknown_spans.append((max(a["t"], b["t"] - timedelta(days=b["nn"] - 1)), b["t"], f"episode starts at update {b['nn']}"))

def level_on(day, cutoff, s):
    lv = 0; any_rep = False
    for r in reports:
        if r["t"] > cutoff: break
        if r["vt"] <= datetime.combine(day, datetime.min.time()) or r["t"] >= datetime.combine(day + timedelta(days=1), datetime.min.time()): continue
        any_rep = True; lv = max(lv, r["lv"].get(s, 0))
    return lv

def unknown(cutoff):
    return any(a <= cutoff <= b for a, b, _ in unknown_spans)

out = f"{ROOT}/data/landslide_warnings/nbro_states.csv"
d0, d1 = date(2020, 7, 21), date(2026, 11, 30)
n = defaultdict(int)
with open(out, "w", newline="") as f:
    w = csv.writer(f); w.writerow(["date", "ds_pcode", "nbro_main", "nbro_ref_0800"])
    day = d0
    while day <= d1:
        c_main = datetime.combine(day - timedelta(days=1), datetime.min.time()) + timedelta(hours=16)
        c_ref = datetime.combine(day, datetime.min.time()) + timedelta(hours=8)
        um, ur = unknown(c_main), unknown(c_ref)
        for d in DS:
            s = d["adm3_pcode"]
            a = -1 if um else level_on(day, c_main, s)
            b = -1 if ur else level_on(day, c_ref, s)
            w.writerow([day.isoformat(), s, a, b]); n[(day >= date(2023, 1, 1), a)] += 1
        day += timedelta(days=1)
print("reports", len(reports), "unknown spans", len(unknown_spans))
for k in sorted(n): print(("test" if k[0] else "before"), "level", k[1], n[k])
with open(f"{ROOT}/data/landslide_warnings/nbro_unknown_spans.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["from", "to", "why"]); [w.writerow([a.isoformat(), b.isoformat(), y]) for a, b, y in sorted(unknown_spans)]
