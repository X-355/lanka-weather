"""Probe the data sources for the soil-moisture landslide test. Prints what each source has; saves nothing."""
import io, json, sys, zipfile
import requests
S = requests.Session(); S.headers["User-Agent"] = "lanka-weather/0.1 (+https://github.com/X-355/lanka-weather)"
def get(u, **k):
    try:
        r = S.get(u, timeout=120, **k); print("GET", r.status_code, len(r.content), u[:160]); return r
    except Exception as e:
        print("FAIL", u[:160], e); return None
print("== Open-Meteo archive (ERA5 / ERA5-Land) soil moisture")
for model in ("era5", "era5_land", None):
    u = ("https://archive-api.open-meteo.com/v1/archive?latitude=6.99&longitude=80.77&start_date=2016-05-10&end_date=2016-05-20"
         "&hourly=soil_moisture_0_to_7cm,soil_moisture_7_to_28cm,soil_moisture_28_to_100cm&timezone=Asia%2FColombo" + (f"&models={model}" if model else ""))
    r = get(u)
    if r is not None and r.ok:
        h = r.json()["hourly"]; print(model, {k: h[k][::24][:11] for k in h if k != "time"})
print("== Open-Meteo forecast soil moisture (ECMWF IFS and default)")
for model in ("ecmwf_ifs025", "best_match", "gfs_seamless", "icon_seamless"):
    u = ("https://api.open-meteo.com/v1/forecast?latitude=6.99&longitude=80.77&past_days=3&forecast_days=3&timezone=Asia%2FColombo"
         "&hourly=soil_moisture_0_to_7cm,soil_moisture_7_to_28cm,soil_moisture_28_to_100cm,soil_moisture_0_to_1cm,soil_moisture_1_to_3cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm&models=" + model)
    r = get(u)
    if r is not None:
        j = r.json()
        if "hourly" in j: print(model, {k: (sum(v is not None for v in j["hourly"][k]), j["hourly"][k][::24][:6]) for k in j["hourly"] if k != "time"})
        else: print(model, j)
print("== NASA GLC export (data.nasa.gov)")
r = get("https://data.nasa.gov/api/views/dd9e-wu2v/rows.csv?accessType=DOWNLOAD")
if r is not None and r.ok:
    import pandas as pd
    d = pd.read_csv(io.BytesIO(r.content)); print(d.columns.tolist())
    lk = d[d.astype(str).apply(lambda c: c.str.contains("Sri Lanka", na=False)).any(axis=1)]
    print("Sri Lanka rows", len(lk)); print(lk.head(3).to_string()[:1500])
print("== COOLR feature services (Sri Lanka bbox)")
bbox = "79.5,5.8,82.0,9.9"
for svc in ("https://gis.earthdata.nasa.gov/gis05/rest/services/Landslides/COOLR_Reports_Points/MapServer/0",
            "https://gis.earthdata.nasa.gov/gis05/rest/services/Landslides/COOLR_Events_Points/MapServer/0",
            "https://gis.earthdata.nasa.gov/gis05/rest/services/Landslides/COOLR_Events_Points/FeatureServer/0"):
    r = get(svc + "/query", params={"where": "1=1", "geometry": bbox, "geometryType": "esriGeometryEnvelope", "inSR": 4326,
                                   "spatialRel": "esriSpatialRelIntersects", "returnCountOnly": "true", "f": "json"})
    if r is not None: print(r.text[:300])
    r = get(svc + "/query", params={"where": "1=1", "geometry": bbox, "geometryType": "esriGeometryEnvelope", "inSR": 4326,
                                   "spatialRel": "esriSpatialRelIntersects", "outFields": "*", "resultRecordCount": 3, "f": "json"})
    if r is not None: print(r.text[:2500])
print("== DesInventar Sri Lanka (HDX and desinventar.net)")
for u in ("https://data.humdata.org/dataset/08c9ca36-8b95-4361-abf1-ce21bfc49184/resource/4cb4bd14-e5ba-4443-af23-948bfb05f479/download/di_report-srilanka.xls",
          "https://www.desinventar.net/DesInventar/download/DI_export_lka.zip",
          "https://www.desinventar.net/DesInventar/download_base.jsp?countrycode=lka"):
    r = get(u)
    if r is None or not r.ok: continue
    b = r.content; print("head", b[:200])
    if u.endswith(".xls"):
        import pandas as pd
        try:
            x = pd.read_html(io.BytesIO(b))
            for t in x[:3]: print(t.shape, t.head(5).to_string()[:1500])
        except Exception as e:
            print("read_html", e)
            try: x = pd.read_excel(io.BytesIO(b)); print(x.shape, x.head().to_string()[:1500])
            except Exception as e2: print("read_excel", e2)
    if b[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(b)); print(z.namelist()[:20])
