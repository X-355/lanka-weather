"""Probe the DesInventar XML export (desinventar.net) for Sri Lanka landslide records. Prints a summary; saves nothing."""
import io, re, zipfile, collections
import requests
S = requests.Session(); S.headers["User-Agent"] = "lanka-weather/0.1 (+https://github.com/X-355/lanka-weather)"
r = S.get("https://www.desinventar.net/DesInventar/download/DI_export_lka.zip", timeout=300); print(r.status_code, len(r.content))
z = zipfile.ZipFile(io.BytesIO(r.content))
for n in z.namelist(): print(n, z.getinfo(n).file_size)
x = z.read("DI_export_lka.xml").decode("utf-8", "replace")
print(x[:3000])
tags = collections.Counter(re.findall(r"<([A-Za-z_][\w\-]*)[ >]", x[:5_000_000])); print(tags.most_common(80))
i = x.find("LANDSLIDE"); print(x[max(0, i - 3000): i + 1500])
import shapefile  # pyshp
for n in ("ditric", "provi"):
    open(f"/tmp/{n}.dbf", "wb").write(z.read(f"{n}.dbf"))
    try:
        from dbfread import DBF
        for rec in list(DBF(f"/tmp/{n}.dbf"))[:40]: print(dict(rec))
    except Exception as e: print("dbf", e)
