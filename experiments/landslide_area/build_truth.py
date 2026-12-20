"""Truth table per RULES.md Amendment 1: for each DS (13 prone districts) and day 2018-01-01..2026-11-30:
1 = a same-row landslide-type incident; -1 = unknown (a possible but unconfirmed incident); 0 = none recorded."""
import csv, os
from datetime import date, timedelta
from collections import defaultdict
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PRONE = ("Badulla", "Colombo", "Galle", "Gampaha", "Kalutara", "Kandy", "Kegalle", "Kurunegala", "Matale", "Matara",
         "Monaragala", "Nuwara Eliya", "Ratnapura")
DS = [d for d in csv.DictReader(open(f"{ROOT}/config/ds_divisions.csv", encoding="utf-8")) if d["adm2_name"] in PRONE]
PC = {d["adm3_pcode"] for d in DS}
BYD = defaultdict(list)
for d in DS: BYD[d["adm2_name"]].append(d["adm3_pcode"])
idx = {os.path.basename(r["pdf_url"]).rsplit(".", 1)[0]: r["date"] for r in csv.DictReader(open(f"{ROOT}/data/landslide_warnings/dmc_sitrep_index.csv"))}
R = list(csv.DictReader(open(f"{ROOT}/data/landslide_events/dmc_sitrep_incidents_v2.csv", encoding="utf-8")))
pos, unk = set(), set()
D0, D1 = date(2018, 1, 1), date(2026, 11, 30)
for r in R:
    if r["risk_only"] != "0": continue
    if r["same_row"] == "1" and r["ds"] and r["incident_date"]:
        if r["ds_pcode"] in PC: pos.add((r["incident_date"], r["ds_pcode"]))
        continue
    days = [r["incident_date"]] if r["incident_date"] else []
    if not days and r["report"] in idx:
        rd = date.fromisoformat(idx[r["report"]]); days = [(rd + timedelta(days=k)).isoformat() for k in range(-3, 4)]
    cands = [c for c in r["cands"].split(";") if c] if r["cands"] else []
    if not cands: cands = BYD.get(r["cand_district"], [])
    for dd in days:
        for c in cands:
            if c in PC: unk.add((dd, c))
n = defaultdict(int)
with open(f"{ROOT}/data/landslide_events/truth_ds_day.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["date", "ds_pcode", "label"])
    day = D0
    while day <= D1:
        for p in sorted(PC):
            k = (day.isoformat(), p)
            lab = 1 if k in pos else (-1 if k in unk else 0)
            w.writerow([k[0], p, lab]); n[(day >= date(2023, 1, 1), lab)] += 1
        day += timedelta(days=1)
for k in sorted(n): print("test" if k[0] else "train", "label", k[1], n[k])
