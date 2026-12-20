"""Version 2 of the situation-report reader (the 21 Dec hand check of v1 found too many DS/date errors).

Tables print each DS name and each date once, vertically centred on the rows they cover. So, inside one district block
(rows between two "District Total" lines):
- DS labels are taken only from the DS column (its x position is learnt from the labels in the block);
- each landslide-type row gets the DS label nearest to it in lines (a tie = ambiguous, left out);
- its date is the date on its own line, else the nearest date on a line with no other incident of its own
  (a tie = ambiguous, left out).
Incident rows marked risk/warning/watch/evacuation are not incidents."""
import csv, os, re, sys, tarfile, statistics
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parse_sitreps import ds_from_cell, DKEY, norm, ROOT, KIND, RISK, DATE

HAZ = re.compile(r"(?i)flood|wind|rain|lightn|tree|fire|drought|drown|land\s*slide|landslid|cut+ing|rock|slip|wall|storm|"
                 r"tornado|surge|erosion|collaps|subsid|elephant|accident|cyclone")
TOTAL = re.compile(r"(?i)district\s*total|province\s*total|එකතුව")
DISTRICTS = set(DKEY.values())

def chunks(L):
    return [(m.start(), m.group(0)) for m in re.finditer(r"\S+(?: \S+)*", L)]

def parse(name, text, rows):
    lines = text.splitlines()
    blocks, cur = [], []
    for i, L in enumerate(lines):
        if TOTAL.search(L):
            if cur: blocks.append(cur)
            cur = []
        else:
            cur.append(i)
    if cur: blocks.append(cur)
    for B in blocks:
        labels = []                                         # (line, x, ds row)
        for i in B:
            for x, c in chunks(lines[i]):
                if HAZ.search(c) or DATE.search(c) or not re.search(r"[A-Za-z]{4,}", c): continue
                d = ds_from_cell(c)
                if not d:
                    ws = c.split(" ")
                    for n in (3, 2, 1):
                        for a in range(len(ws) - n, -1, -1):
                            sub = " ".join(ws[a:a + n])
                            if norm(sub) in {norm(k) for k in DISTRICTS} or len(norm(sub)) < 5: continue
                            d = ds_from_cell(sub)
                            if d: break
                        if d: break
                if d: labels.append((i, x, d, norm(c) in {norm(k) for k in DISTRICTS}))
        nd = [x for _, x, _, isdist in labels if not isdist]
        if not nd: continue
        colx = statistics.median(nd)
        same = {}
        for i, x, d, isd in labels:
            if not isd or abs(x - colx) <= 14:     # a district-named DS (e.g. Nuwara Eliya) counts when it sits in the DS column
                same.setdefault(i, d)
        labels = [(i, d) for i, x, d, _ in labels if abs(x - colx) <= 14]
        haz_lines = {i for i in B if HAZ.search(lines[i])}
        dates = [(i, m) for i in B for m in [DATE.search(lines[i])] if m]
        for i in B:
            L = lines[i]
            kinds = [k for k, rx in KIND if rx.search(L)]
            if not kinds: continue
            m0 = min(rx.search(L).start() for k, rx in KIND if rx.search(L))
            nxt = lines[i + 1][max(0, m0 - 2): m0 + 30] if i + 1 < len(lines) else ""
            risk = bool(RISK.search(L[max(0, m0 - 20):m0 + 40])) or bool(RISK.search(nxt) and not HAZ.search(nxt.replace("Risk", "")[:0]))
            # DS: nearest label
            ds, why = None, ""
            named = [c for x, c in chunks(L) if abs(x - colx) <= 14 and re.search(r"[A-Za-z]{4,}", c) and not HAZ.search(c)
                     and not DATE.search(c) and norm(c) not in {norm(k) for k in DISTRICTS}]
            if i not in same and named:
                why = "unknown_ds"                      # a DS is named on this row but not recognised: don't guess
            elif i in same:
                ds = same[i]
            elif labels:
                dist = sorted(((abs(j - i), j, d) for j, d in labels), key=lambda z: (z[0], z[1]))
                if len(dist) > 1 and dist[0][0] == dist[1][0] and dist[0][2]["adm3_pcode"] != dist[1][2]["adm3_pcode"]:
                    why = "ds_tie"
                else:
                    ds = dist[0][2]
            rest = DATE.sub(" ", L[m0:])
            if not re.search(r"\b\d+\b", rest):
                why = why or "no_counts"
            # date
            date, dm = "", DATE.search(L)
            if not dm:
                cand = sorted(((abs(j - i), j, m) for j, m in dates if (j == i or j not in haz_lines) and abs(j - i) <= 2), key=lambda z: (z[0], z[1]))
                if cand and not (len(cand) > 1 and cand[0][0] == cand[1][0] and cand[0][2].group(0) != cand[1][2].group(0)):
                    dm = cand[0][2]
                elif cand: why = why or "date_tie"
            if dm: date = f"{dm.group(1)}-{int(dm.group(2)):02d}-{int(dm.group(3)):02d}"
            near = sorted({d["adm3_pcode"] for j, d in labels if abs(j - i) <= 3} | ({ds["adm3_pcode"]} if ds else set()))
            same_row = int(i in same and why == "")
            cdist = (ds or (min(labels, key=lambda z: abs(z[0] - i))[1] if labels else None) or {}).get("adm2_name", "")
            if why in ("ds_tie", "unknown_ds"): ds = None
            if why == "date_tie": date = ""
            rows.append({"report": name, "district": ds["adm2_name"] if ds else "", "ds_pcode": ds["adm3_pcode"] if ds else "",
                         "ds": ds["adm3_name"] if ds else "", "kind": "+".join(kinds), "risk_only": int(risk),
                         "incident_date": date, "note": why, "same_row": same_row,
                         "cands": ";".join(near), "cand_district": cdist, "line": re.sub(r"\s+", " ", L).strip()[:200]})

if __name__ == "__main__":
    rows = []
    with tarfile.open(f"{ROOT}/data/landslide_warnings/text/dmc_text_extracted.tgz") as t:
        for m in t.getmembers():
            if m.isfile() and m.name.startswith("txt/sr/") and m.name.endswith(".txt"):
                parse(os.path.basename(m.name)[:-4], t.extractfile(m).read().decode("utf-8", "replace"), rows)
    out = f"{ROOT}/data/landslide_events/dmc_sitrep_incidents_v2.csv"
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    print(len(rows), "rows ->", out)
