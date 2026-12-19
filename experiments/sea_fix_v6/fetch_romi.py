"""Sea fix v6 data (rules: RULES.md here): NOAA's real-time OLR MJO Index (ROMI), PC1 and PC2, daily.
Standard library only. Writes data/romi.csv (date, pc1, pc2, amplitude) for days from 2023 on."""
import csv, sys, time, urllib.request
from pathlib import Path

URL = "https://psl.noaa.gov/mjo/mjoindex/romi.cpcolr.1x.txt"
OUT = Path(__file__).resolve().parent / "data"
UA = {"User-Agent": "Sri Lanka Weather Lab research (github.com/X-355/lanka-weather)"}

txt = ""
for i in range(4):
    try:
        with urllib.request.urlopen(urllib.request.Request(URL, headers=UA), timeout=120) as r:
            txt = r.read().decode("utf-8", "replace"); break
    except Exception as e:  # noqa: BLE001
        print(f"retry {i + 1}: {e}", file=sys.stderr); time.sleep(15 * (i + 1))
rows = []
for line in txt.splitlines():
    p = line.split()
    if len(p) < 7 or not p[0].isdigit():
        continue
    try:
        y, m, d = int(p[0]), int(p[1]), int(p[2]); pc1, pc2, amp = float(p[4]), float(p[5]), float(p[6])
    except ValueError:
        continue
    if y < 2023 or abs(pc1) > 900 or abs(pc2) > 900:
        continue
    rows.append({"date": f"{y:04d}-{m:02d}-{d:02d}", "pc1": pc1, "pc2": pc2, "amplitude": amp})
OUT.mkdir(parents=True, exist_ok=True)
if rows:
    with open(OUT / "romi.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["date", "pc1", "pc2", "amplitude"]); w.writeheader(); w.writerows(rows)
print(f"ROMI: {len(rows)} days" + (f", {rows[0]['date']} to {rows[-1]['date']}" if rows else " (none)"))
print("first lines of the file:"); print("\n".join(txt.splitlines()[:3]))
