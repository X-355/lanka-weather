"""Probe the data sources for the soil-moisture landslide test. Prints what each source has; saves nothing."""
import io, json
import pandas as pd, requests
S = requests.Session(); S.headers["User-Agent"] = "lanka-weather/0.1 (+https://github.com/X-355/lanka-weather)"
def get(u, **k):
    try:
        r = S.get(u, timeout=180, **k); print("GET", r.status_code, len(r.content), u[:140]); return r
    except Exception as e:
        print("FAIL", u[:140], e); return None
pd.set_option("display.width", 250); pd.set_option("display.max_columns", 40)
print("== DesInventar (HDX TSV)")
r = get("https://data.humdata.org/dataset/08c9ca36-8b95-4361-abf1-ce21bfc49184/resource/4cb4bd14-e5ba-4443-af23-948bfb05f479/download/di_report-srilanka.xls")
d = pd.read_csv(io.BytesIO(r.content), sep="\t", encoding="latin-1", low_memory=False)
print(d.shape); print(d.columns.tolist()); print(d.head(3).T.to_string()[:3000])
print(d["Event"].value_counts().head(30).to_string())
ls = d[d["Event"].astype(str).str.upper().str.contains("LANDSLIDE|SLIDE|ROCK|MUD|CUT", regex=True)]
print("landslide-like", len(ls)); print(ls["Event"].value_counts().to_string())
dt = pd.to_datetime(ls["Date (YMD)"].astype(str).str.replace("/", "-"), errors="coerce")
print("bad dates", dt.isna().sum(), "range", dt.min(), dt.max())
print(dt.dt.year.value_counts().sort_index().to_string())
print("day precision sample", ls["Date (YMD)"].astype(str).head(20).tolist())
print(ls["Code District"].value_counts().head(30).to_string())
print(ls[["Code Region", "Code District", "Code Commune", "Location"]].head(10).to_string())
print("== NASA GLC export")
r = get("https://data.nasa.gov/docs/legacy/Global_Landslide_Catalog_Export/Global_Landslide_Catalog_Export_rows.csv")
if r is not None and r.ok:
    g = pd.read_csv(io.BytesIO(r.content), low_memory=False); print(g.shape, g.columns.tolist())
    lk = g[g.astype(str).apply(lambda c: c.str.contains("Sri Lanka", na=False)).any(axis=1)]
    print("Sri Lanka", len(lk)); print(lk.head(3).T.to_string()[:2500])
    for c in lk.columns:
        if "date" in c.lower(): print(c, pd.to_datetime(lk[c], errors="coerce").dt.year.value_counts().sort_index().to_dict())
print("== COOLR portal feature services")
bbox = "79.5,5.8,82.0,9.9"
for svc in ("https://gis.earthdata.nasa.gov/portal/rest/services/Landslides/COOLR_Reports_Points/FeatureServer/0",
            "https://gis.earthdata.nasa.gov/portal/rest/services/Landslides/COOLR_Events_Points/FeatureServer/0"):
    q = {"where": "1=1", "geometry": bbox, "geometryType": "esriGeometryEnvelope", "inSR": 4326, "spatialRel": "esriSpatialRelIntersects", "f": "json"}
    r = get(svc + "/query", params={**q, "returnCountOnly": "true"})
    if r is not None: print(r.text[:300])
    r = get(svc + "/query", params={**q, "outFields": "*", "returnGeometry": "true", "outSR": 4326, "resultRecordCount": 2000})
    if r is not None and r.ok:
        try:
            j = r.json(); f = [x["attributes"] | {"x": x.get("geometry", {}).get("x"), "y": x.get("geometry", {}).get("y")} for x in j.get("features", [])]
            c = pd.DataFrame(f); print(c.shape, c.columns.tolist()); print(c.head(3).T.to_string()[:2500])
            for col in c.columns:
                if "date" in col.lower():
                    v = pd.to_datetime(c[col], unit="ms", errors="coerce") if pd.api.types.is_numeric_dtype(c[col]) else pd.to_datetime(c[col], errors="coerce")
                    print(col, v.dt.year.value_counts().sort_index().to_dict())
            for col in ("landslide_trigger", "event_import_source", "location_accuracy", "landslide_category"):
                if col in c: print(col, c[col].value_counts().to_dict())
        except Exception as e: print("parse", e, r.text[:500])
