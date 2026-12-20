"""Landslide incidents from DMC situation reports (text from pdftotext -layout).

Heuristic table reader: tracks the current district, finds lines whose incident cell names a landslide-type event,
then takes the DS division and date from that line or its neighbours. Output: one row per (report, DS, type, date)."""
import csv, difflib, os, re, sys, tarfile, io
from collections import defaultdict
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
norm = lambda s: re.sub(r"[^a-z]", "", (s or "").lower())

DS = list(csv.DictReader(open(f"{ROOT}/config/ds_divisions.csv", encoding="utf-8")))
DIST = sorted({d["adm2_name"] for d in DS})
DALIAS = {"rathnapura": "Ratnapura", "nuwaraeliya": "Nuwara Eliya", "moneragala": "Monaragala", "kurunagala": "Kurunegala",
          "mullativu": "Mullaitivu", "mulathivu": "Mullaitivu", "kaluthara": "Kalutara", "hambanthota": "Hambantota",
          "anuradapura": "Anuradhapura", "polonnaruwa": "Polonnaruwa", "batticaloa": "Batticaloa", "trincomalee": "Trincomalee",
          "kegalla": "Kegalle", "badula": "Badulla", "mathale": "Matale", "mathara": "Matara", "puttlam": "Puttalam"}
DKEY = {norm(d): d for d in DIST} | DALIAS
by_dist = defaultdict(list)
ALLDS = {}
for d in DS: by_dist[d["adm2_name"]].append(d)
_cnt = defaultdict(int)
for d in DS: _cnt[norm(d["adm3_name"])] += 1
ALLDS = {norm(d["adm3_name"]): d for d in DS if _cnt[norm(d["adm3_name"])] == 1}   # names unique in the country
DS_ALIAS = {"ruwanwela": "ruwanwella", "kothmale": "kotmale", "bandarawela": "bandarawela", "haliela": "haliela",
            "kothmaleeast": "kotmaleeast", "kothmalewest": "kotmalewest", "rathnapura": "ratnapura", "walapane": "walapane",
            "udadumbara": "ududumbara", "alauwa": "alawwa", "alauva": "alawwa", "kadawatsatara": "kadawathsathara", "galagedara": "galagedara", "yatiyanthota": "yatiyantota", "deraniyagala": "deraniyagala"}

KIND = [("cutting", re.compile(r"cut+ing\s*fa\w*|cut\s*slope|cutt\w*\s*fail", re.I)),
        ("rockfall", re.compile(r"rock\s*fall|boulder", re.I)),
        ("earthslip", re.compile(r"earth\s*slip|earth\s*slide|land\s*slip|slope\s*fail", re.I)),
        ("landslide", re.compile(r"land\s*slide|landslid", re.I))]
RISK = re.compile(r"risk|riak|rsik|warn|threat|evacuat|watch", re.I)
DATE = re.compile(r"(20[12]\d)\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})")

SUFFIX = re.compile(r"(korale|pattu|palatha|palata|pallegama|ds|dsd|division)$")
NAT = defaultdict(list)                      # normalised name (and name without suffix) -> DS rows
for d in DS:
    k = norm(d["adm3_name"]); NAT[k].append(d)
    k2 = SUFFIX.sub("", k)
    if k2 != k and len(k2) >= 5: NAT[k2].append(d)
KEYS = list(NAT)

def ds_from_cell(text, dist=None):
    """DS named in a table cell (rightmost match wins: the DS column sits just left of the incident column)."""
    found = None
    for w in re.split(r"\s{2,}|/", text):
        w = w.strip()
        if not re.search(r"[A-Za-z]{4,}", w): continue
        k = norm(w); k = DS_ALIAS.get(k, k)
        if len(k) < 4: continue
        hits = NAT.get(k) or NAT.get(k.replace("w", "v")) or NAT.get(k.replace("v", "w")) or NAT.get(k.replace("th", "t"))
        if not hits:
            m = difflib.get_close_matches(k, KEYS, n=1, cutoff=0.86)
            hits = NAT.get(m[0]) if m else None
        if not hits: continue
        if len(hits) > 1 and dist:
            hits = [h for h in hits if h["adm2_name"] == dist] or hits
        if len(hits) == 1: found = hits[0]
    return found

def parse(name, text, rows):
    lines = text.splitlines()
    dist = None
    for i, L in enumerate(lines):
        for w in re.findall(r"[A-Za-z][A-Za-z ]{3,}", L):
            k = norm(w)
            if k in DKEY: dist = DKEY[k]
        kinds = [k for k, rx in KIND if rx.search(L)]
        if not kinds: continue
        seg = L
        risk = bool(RISK.search(L)) or (i + 1 < len(lines) and RISK.search(lines[i + 1][:120] if False else "") is not None)
        # incident cell may wrap onto the next line ("Landslide" / "Risk"); look right below at the same columns
        m0 = min(rx.search(L).start() for k, rx in KIND if rx.search(L))
        nxt = lines[i + 1][max(0, m0 - 2): m0 + 30] if i + 1 < len(lines) else ""
        if RISK.search(nxt): risk = True
        win = "\n".join(lines[max(0, i - 2): i + 3])
        d = None
        lo = max(0, m0 - 48)
        for j in (i, i - 1, i + 1, i - 2, i + 2):
            if 0 <= j < len(lines):
                cell = lines[j][lo:m0]
                d = ds_from_cell(cell, dist)
                if d: break
        dm = DATE.search(L) or DATE.search(win)
        date = f"{dm.group(1)}-{int(dm.group(2)):02d}-{int(dm.group(3)):02d}" if dm else ""
        rows.append({"report": name, "district": d["adm2_name"] if d else (dist or ""), "ds_pcode": d["adm3_pcode"] if d else "",
                     "ds": d["adm3_name"] if d else "", "kind": "+".join(kinds), "risk_only": int(risk),
                     "incident_date": date, "line": re.sub(r"\s+", " ", L).strip()[:200]})

if __name__ == "__main__":
    tgz = f"{ROOT}/data/landslide_warnings/text/dmc_text_extracted.tgz"
    rows = []
    with tarfile.open(tgz) as t:
        for m in t.getmembers():
            if m.isfile() and m.name.startswith("txt/sr/") and m.name.endswith(".txt"):
                parse(os.path.basename(m.name)[:-4], t.extractfile(m).read().decode("utf-8", "replace"), rows)
    out = f"{ROOT}/data/landslide_events/dmc_sitrep_incidents_raw.csv"
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    print(len(rows), "incident lines ->", out)
