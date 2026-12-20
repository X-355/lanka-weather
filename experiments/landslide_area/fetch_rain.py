"""Hourly ERA5 rain (Open-Meteo archive, model era5) for the landslide area test (experiments/landslide_area/RULES.md).

One request per ERA5 grid cell (0.25 deg) and year: Open-Meteo returns the nearest grid point anyway, so DS divisions
sharing a cell share its series. Saved per cell and year; re-running only fetches what is missing."""
import csv, logging, sys
from datetime import date
from pathlib import Path
import pandas as pd
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from lankaweather.http import Client, BudgetExhausted, RateLimited, openmeteo_weight

log = logging.getLogger("rain")
PRONE = ("Badulla", "Colombo", "Galle", "Gampaha", "Kalutara", "Kandy", "Kegalle", "Kurunegala", "Matale", "Matara",
         "Monaragala", "Nuwara Eliya", "Ratnapura")
OUT = ROOT / "data" / "raw" / "era5_hourly_ds"
START, END = date(2017, 11, 1), date(2026, 12, 15)

def cells():
    D = [d for d in csv.DictReader(open(ROOT / "config/ds_divisions.csv", encoding="utf-8")) if d["adm2_name"] in PRONE]
    m = {}
    for d in D:
        c = (round(float(d["lat"]) * 4) / 4, round(float(d["lon"]) * 4) / 4)
        m.setdefault(c, []).append(d["adm3_pcode"])
    return D, m

def main(budget: float):
    D, m = cells()
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "ds_cells.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["ds_pcode", "ds", "district", "cell_lat", "cell_lon"])
        for d in D:
            w.writerow([d["adm3_pcode"], d["adm3_name"], d["adm2_name"], round(float(d["lat"]) * 4) / 4, round(float(d["lon"]) * 4) / 4])
    client = Client(budget=budget)
    done = skipped = 0
    try:
        for (la, lo) in sorted(m):
            for y in range(START.year, END.year + 1):
                p = OUT / f"{la:.2f}_{lo:.2f}_{y}.parquet"
                if p.exists():
                    skipped += 1; continue
                y0, y1 = max(START, date(y, 1, 1)), min(END, date(y, 12, 31))
                j = client.get_json("https://archive-api.open-meteo.com/v1/archive", {
                    "latitude": la, "longitude": lo, "start_date": y0.isoformat(), "end_date": y1.isoformat(),
                    "hourly": "precipitation", "timezone": "Asia/Colombo", "models": "era5"},
                    weight=openmeteo_weight(1, (y1 - y0).days + 1))
                h = pd.DataFrame(j["hourly"]); h["time"] = pd.to_datetime(h["time"])
                h.to_parquet(p, index=False); done += 1
                log.info("cell %.2f,%.2f %d: %d hours", la, lo, y, len(h))
    except (BudgetExhausted, RateLimited) as e:
        log.warning("stopping early: %s (re-run to resume)", e)
    print(f"cells {len(m)}, fetched {done}, already had {skipped}")

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 6000)
