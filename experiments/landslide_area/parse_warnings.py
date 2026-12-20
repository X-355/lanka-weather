"""NBRO landslide early-warning levels by DS division, from the DMC warning reports (pdftotext -layout text).
Handles the table format used from 2020 (columns District | Level 1 (Yellow) | Level 2 (Amber) | Level 3 (Red))."""
import csv, os, re, sys, tarfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parse_sitreps import ds_from_cell, DKEY, norm, ROOT

VALID = re.compile(r"From\s*(\d{1,2})[:.](\d{2})\s*hrs?\s*on\s*(\d{1,2})[./](\d{1,2})[./](20\d\d)\s*To\s*(\d{1,2})[:.](\d{2})\s*hrs?\s*on\s*(\d{1,2})[./](\d{1,2})[./](20\d\d)", re.I)
MID = re.compile(r"Message\s*ID\s*:\s*(\S+)", re.I)
HDR = re.compile(r"Level\s*1.*?Level\s*2.*?Level\s*3", re.I)
STOP = re.compile(r"^\s*(Note\s*:|Special Note|Areas and places)", re.I)
FILL = re.compile(r"divisional\s+secretariat|division\(s\)|\(dsd\)|surrounding\s+areas|and\s+surrounding|dsd", re.I)

def parse(name, s, out):
    lines = s.splitlines()
    h = next((i for i, L in enumerate(lines) if HDR.search(L)), None)
    if h is None: return False
    H = lines[h]
    p1, p2, p3 = (m.start() for m in re.finditer(r"Level\s*[123]", H))
    v = VALID.search(s); mid = MID.search(s)
    vfrom = f"{v.group(5)}-{int(v.group(4)):02d}-{int(v.group(3)):02d} {int(v.group(1)):02d}:{v.group(2)}" if v else ""
    vto = f"{v.group(10)}-{int(v.group(9)):02d}-{int(v.group(8)):02d} {int(v.group(6)):02d}:{v.group(7)}" if v else ""
    hs = [m for m in re.finditer(r"Level\s*[123][^L]*", H)]
    centres = [(m.start() + len(m.group(0).rstrip()) / 2) for m in hs]
    blocks, cur = [], None          # one block per district: [district, [txt L1, L2, L3]]
    for L in lines[h + 1:]:
        if STOP.search(L): break
        dname = None
        for m in re.finditer(r"\S+(?: \S+)*", L):
            chunk, c0 = m.group(0), m.start()
            if c0 < 4 and norm(chunk) in DKEY:
                dname = DKEY[norm(chunk)]; continue
            mid_ = c0 + len(chunk) / 2
            k = min(range(3), key=lambda j: abs(centres[j] - mid_))
            if cur is None:
                cur = [None, ["", "", ""]]; blocks.append(cur)
            cur[1][k] += "  " + chunk
        if dname:
            if cur is not None and cur[0] is None: cur[0] = dname
            else:
                cur = [dname, ["", "", ""]]; blocks.append(cur)
    # a district name can sit in the middle of its block (vertically centred): give orphan text to the next district
    # the district name usually sits in the middle of its rows: text after it, until the next block's text starts, is
    # still its own. A block "closes" when a new district appears, so text between two names is split by proximity:
    # simple rule: text belongs to the block whose district name is nearest above or below; handled by starting a
    # new block only at a district line once the current block already has a name.
    n = 0
    for dist, txt in blocks:
        if not dist: continue
        for lvl, t in enumerate(txt, 1):
            t = FILL.sub("  ", t.replace("*", " "))
            for part in re.split(r",|\band\b|\bor\b|\s{2,}|↑|↓", t):
                part = part.strip()
                if len(re.sub(r"[^A-Za-z]", "", part)) < 4: continue
                d = ds_from_cell(part, dist)
                if d:
                    out.append({"report": name, "message_id": mid.group(1) if mid else "", "valid_from": vfrom, "valid_to": vto,
                                "district": d["adm2_name"], "ds_pcode": d["adm3_pcode"], "ds": d["adm3_name"], "level": lvl})
                    n += 1
    return True

if __name__ == "__main__":
    rows, ok, bad = [], 0, []
    with tarfile.open(f"{ROOT}/data/landslide_warnings/text/dmc_text_extracted.tgz") as t:
        for m in t.getmembers():
            if m.isfile() and m.name.startswith("txt/lw/") and m.name.endswith(".txt"):
                nm = os.path.basename(m.name)[:-4]
                if parse(nm, t.extractfile(m).read().decode("utf-8", "replace"), rows): ok += 1
                else: bad.append(nm)
    seen, uniq = set(), []
    for r in rows:
        k = (r["report"], r["ds_pcode"])
        if k in seen: continue
        seen.add(k); uniq.append(r)
    out = f"{ROOT}/data/landslide_warnings/nbro_warning_levels.csv"
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(uniq[0])); w.writeheader(); w.writerows(uniq)
    print(f"{ok} reports in the table format, {len(bad)} in other formats; {len(uniq)} DS-level warnings -> {out}")
