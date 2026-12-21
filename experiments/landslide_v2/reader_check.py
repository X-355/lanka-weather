"""Reader checks required by RULES.md before fitting (seed 20261221):
- 100 random landslide units (1 Jan 2018 – 30 Nov 2026), each shown with its report lines, for a hand check of
  district and date (or window);
- 30 random district summary rows (summary-layout reports), for a hand check of date range, widest-range episode and
  hazard type.
Writes reader_check_units.md and reader_check_summary.md (the evidence); the hand verdicts go in reader_check.csv.
"""
import csv, importlib.util, os, random, re, tarfile, tempfile
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
spec = importlib.util.spec_from_file_location("tr", f"{HERE}/truth.py")
tr = importlib.util.module_from_spec(spec); spec.loader.exec_module(tr)
fx = tr.fx
SEED, END = 20261221, date(2026, 11, 30)


def texts():
    tmp = tempfile.mkdtemp()
    with tarfile.open(f"{ROOT}/data/landslide_warnings/text/dmc_text_extracted.tgz") as t:
        t.extractall(tmp, filter="data")
    d = os.path.join(tmp, "txt", "sr")
    return {f[:-4]: open(os.path.join(d, f), errors="ignore").read() for f in os.listdir(d)}


def context(text, line, n=3):
    L = text.splitlines()
    want = re.sub(r"\s+", " ", line).strip()[:60]
    for i, x in enumerate(L):
        if re.sub(r"\s+", " ", x).strip()[:60] == want:
            return "\n".join(f"{'>>' if j == i else '  '} {L[j].rstrip()[:170]}" for j in range(max(0, i - n), min(len(L), i + n + 1)))
    return "(line not found)"


def recheck_summary(seed=20261223):
    """Fresh sample of 30 summary rows after the date-reading fix (seed fixed before looking)."""
    T = texts()
    blocks = []
    for name, text in sorted(T.items()):
        if fx.SUMMARY.search(text):
            for b in fx.END.split(text):
                if fx.SUMMARY.search(b):
                    blocks.append((name, b.strip()))
    rnd = random.Random(seed)
    with open(f"{HERE}/reader_check_summary_2.md", "w") as f:
        f.write(f"# Reader re-check after the date fix: 30 fresh random summary rows (seed {seed}), of {len(blocks)}\n\n")
        for n, (name, b) in enumerate(rnd.sample(blocks, 30), 1):
            hz = fx.RISK.sub(" ", b)               # risk test as at the time of this re-check (before the wrap fix)
            ds = sorted(tr.summary_dates(b))
            lines = [l.rstrip()[:200] for l in b.splitlines() if l.strip()]
            k = next((i for i, l in enumerate(lines) if fx.SUMMARY.search(l)), 0)
            f.write(f"## {n}. {name}\nReader: district={fx.district_of(b)}, "
                    f"dates={ds[0].isoformat() + ' to ' + ds[-1].isoformat() + ' (' + str(len(ds)) + ' days)' if ds else 'none'}, "
                    f"landslide-type={bool(fx.SLIDE.search(hz))}, ref={bool(tr.REF_WORDS.search(hz))}\n"
                    f"```\n" + "\n".join(lines[max(0, k - 5):k + 6]) + "\n```\n\n")


def main():
    T = texts()
    rows = [r for r in csv.DictReader(open(f"{ROOT}/data/landslide_events/dmc_sitrep_incidents_v2.csv", encoding="utf-8"))]
    truth = [r for r in csv.DictReader(open(tr.OUT)) if r["label"] == "1" and r["date"] <= END.isoformat()]
    units, seen = [], set()
    for r in truth:
        u = r["window"] or (r["date"], r["district"])
        if u not in seen:
            seen.add(u); units.append(r)
    rnd = random.Random(SEED)
    pick = rnd.sample(units, 100)
    jf = f"{HERE}/judged_units.txt"
    if os.path.exists(jf):          # the 100 units drawn (seed 20261221) and judged on 21 Dec, before the reader fixes
        pick = []
        for u in open(jf).read().split("\n"):
            d, dt = u.rsplit(" ", 1)
            pick.append({"district": tr.key(d), "date": dt, "window": ""})
    with open(f"{HERE}/reader_check_units.md", "w") as f:
        f.write(f"# Reader check: 100 random landslide units (seed {SEED}), drawn and judged on 21 Dec 2026 before the "
                "reader fixes; verdicts in reader_check.csv\n\n")
        for n, u in enumerate(pick, 1):
            dist = next(p for p in tr.PRONE if tr.key(p) == u["district"])
            f.write(f"## {n}. {dist}, {u['date']}{' (window ' + u['window'] + ')' if u['window'] else ''}\n\n")
            ev = [r for r in rows if r["risk_only"] == "0" and r["incident_date"] == u["date"] and
                  (r["district"] or r["cand_district"]) == dist and r["note"] != "no_counts"][:2]
            if ev:
                for r in ev:
                    f.write(f"Report {r['report']} (reader: {r['kind']}, note '{r['note']}'):\n```\n{context(T.get(r['report'], ''), r['line'])}\n```\n")
            else:
                f.write("Source: district summary row (summary-layout report).\n")
                for name, text in sorted(T.items()):
                    if not fx.SUMMARY.search(text):
                        continue
                    for b in fx.END.split(text):
                        if fx.SUMMARY.search(b) and fx.district_of(b) == dist and date.fromisoformat(u["date"]) in fx.block_dates(b):
                            f.write(f"Report {name}:\n```\n{b.strip()[:900]}\n```\n")
                            break
                    else:
                        continue
                    break
            f.write("\n")
    blocks = []
    for name, text in sorted(T.items()):
        if fx.SUMMARY.search(text):
            for b in fx.END.split(text):
                if fx.SUMMARY.search(b):
                    blocks.append((name, b.strip()))
    rnd = random.Random(SEED + 1)
    with open(f"{HERE}/reader_check_summary.md", "w") as f:
        f.write(f"# Reader check: 30 random summary rows (seed {SEED + 1}), of {len(blocks)}\n\n")
        for n, (name, b) in enumerate(rnd.sample(blocks, 30), 1):
            hz = fx.RISK.sub(" ", b)
            ds = sorted(fx.block_dates(b))          # as read at the time of this check (before the date fix)
            f.write(f"## {n}. {name}\nReader: district={fx.district_of(b)}, dates={[d.isoformat() for d in ds]}, "
                    f"landslide-type={bool(fx.SLIDE.search(hz))}, ref (landslide/rock fall)={bool(tr.REF_WORDS.search(hz))}\n"
                    f"```\n{b[:900]}\n```\n\n")
    print(len(units), "units;", len(blocks), "summary blocks")


if __name__ == "__main__":
    import sys
    recheck_summary() if "--recheck-summary" in sys.argv else main()
