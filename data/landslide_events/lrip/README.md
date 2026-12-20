# LRIP layer "LSP_12_15_3PM BJ" (NBRO/NBRI Landslide Risk Information Portal)

Exported by the site owner from NBRO's Landslide Risk Information Portal (lrip.nbro.gov.lk, owner NBROADMIN) on
21 Dec 2026, about 01:30 Sri Lanka time. **NBRO/NBRI data: research use only here; credit NBRI and ask before
showing anything derived from it on the site.**

- 1,436 points (EPSG:4326), every one a distinct location, spatially joined ("BJ") to DS divisions (HDX COD-AB adm3, v03).
- 79 DS divisions; Kandy 380, Badulla 368, Nuwara Eliya 318, Matale 169, Kurunegala 94, Kegalle 77, Ratnapura 18,
  Monaragala 11, Gampaha 1. Top DS: Ududumbara 160, Laggala 92, Lunugala 80, Kothmale East 68.
- **No per-landslide date.** `valid_on` is the boundary dataset's date (16 Aug 2022), not the slide date.
- **Confirmed 21 Dec 2026, 03:55:** the separate LRIP layer "Landslide Boundaries After Ditwah Cyclone" (NBROADMIN,
  item created 30 Dec 2025; description: "The landslide boundaries extracted from the Sentinel 2 image are added here.
  1436 count") has the same 1,436 features and the same DS counts, so LSP_12_15_3PM BJ = the Ditwah landslides,
  mapped from Sentinel-2 satellite images. Polygons saved as ditwah_landslide_boundaries.geojson (some carry an area and a
  detection confidence; most are 0). Still no per-slide date: they are dated by the event (Cyclone Ditwah, late Nov 2025).
- Earlier reading (kept for the record): the name ("LSP" = landslide points, "12_15 3PM" = a snapshot time, likely 15 Dec 2025) and the
  pattern (east side of the central hills) suggest the post-Cyclone Ditwah (late Nov 2025) landslide inventory. Treat it
  as "Ditwah, date unknown within the event" until NBRI confirms. In the CSV, lat/lon are the DS centre; use the GeoJSON
  geometry for the landslide location.
