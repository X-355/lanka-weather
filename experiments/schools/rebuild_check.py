"""Does rebuilding the school list from the association's pages give what is on the site? Prints the differences; saves nothing."""
import json, subprocess, sys
from pathlib import Path
F = Path(__file__).resolve().parents[2] / "site/data/schools.json"
old = json.loads(F.read_text())["rows"]
subprocess.run([sys.executable, str(Path(__file__).with_name("build_schools.py"))], check=True)
new = json.loads(F.read_text())["rows"]
A, B = ({(r[0], r[1]): r for r in x} for x in (old, new))
print("D|", len(old), len(new))
for k in sorted(A.keys() - B.keys()): print("D|only on the site", A[k][:6])
for k in sorted(B.keys() - A.keys()): print("D|only in the rebuild", B[k][:6])
for k in sorted(A.keys() & B.keys()):
    a, b = A[k], B[k]
    if a[2] != b[2] or abs(a[3] - b[3]) > .01 or abs(a[4] - b[4]) > .01: print("D|different", a[:5], b[2:5])
