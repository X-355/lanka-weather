# 🌧️ Sri Lanka Weather Lab

An open experiment that tests whether a gradient-boosted tree model can predict **tomorrow's rain** for
all 25 districts of Sri Lanka (one point per district: its capital, except in Gampaha District, where the point is about
14 km from Gampaha town, in the middle of the district). It is scored on years it never saw, against simple baselines and against professional
weather models.

Run by X-355. The code was written with the help of AI tools (Claude). The rules for each new test are fixed in
advance, and each night's forecast is saved publicly before the day it is for.

Everything runs free: **GitHub Actions** does the fetching, training and nightly forecasts. The model is
published to **Hugging Face**, and the results site is a static page on **GitHub Pages** (optionally also
a static HF Space).

| | |
|---|---|
| Site | `https://www.lankaweatherlab.org/` (the old `x-355.github.io/lanka-weather/` link forwards there) |
| Model | [`xi1514r/lanka-weather`](https://huggingface.co/xi1514r/lanka-weather) on Hugging Face |
| Coverage | One point per district, at its capital (Gampaha District's is about 14 km from the town): Ampara, Anuradhapura, Badulla, Batticaloa, Colombo, Galle, Gampaha, Hambantota, Jaffna, Kalutara, Kandy, Kegalle, Kilinochchi, Kurunegala, Mannar, Matale, Matara, Monaragala, Mullaitivu, Nuwara Eliya, Polonnaruwa, Puttalam, Ratnapura, Trincomalee, Vavuniya |

## What's on the site

1. **Weather** (opens first): for any town or village (18,481 on the list) or your own location: the Department of
   Meteorology's current warnings, conditions now, tomorrow's rain chance and highest temperature, rain by time of day,
   48-hour and 7-day forecasts, a farming week, air quality (Copernicus CAMS), heat/UV/outdoor/mosquito guides, sun, moon
   and next Poya, sea state, river levels (Copernicus GloFAS) and a cyclone check (GDACS). Our own rain forecast is made for
   the 25 districts, 166 towns (`config/places.csv`) and, since 29 December 2026, 466 squares of about 11 km that hold every
   other village on the list (`experiments/village_rain`, test running).
   The 🎤 button (here and on Cricket Weather, on the Sinhala pages only) finds a place, school or club by its spoken Sinhala name. Speech is turned
   into text on the visitor's own device by [tinyasr](https://github.com/dkaraush/tinyasr) (Apache 2.0), after an optional
   38 MB download; no sound leaves the device. Tamil is in development. How well it hears different people has not been
   measured yet.
2. **Rain Forecast**: a district map of tomorrow's rain chance, how much rain, and the towns in each district. The
   heavy-rain risk (research only, not a warning) is a part of this tab.
3. **Live Sky**: animated Meteosat clouds and satellite rain estimates, a 3-hour nowcast, then a forecast model to 12 hours.
4. **Rivers & Reservoirs**: a 10-day modelled outlook for the main rivers, and rain upstream of the reservoirs.
5. **Around the Island**: where the weather is good this week, and the sea for fishermen around the coast.
6. **Cricket Weather**: chance of rain during play and dew at the international grounds, or at a school or club you add.
7. **Landslide Watch**: the official landslide warning (NBRI, from dmc.gov.lk; `lankaweather/landslide_warnings.py`), five professional forecasts against the rain amounts at which NBRO warns, and how wet the ground is.
8. **Earthquakes & Tsunami**: recent earthquakes (USGS) and what to do about tsunamis. It issues no warnings.
9. **Monsoon & Rainfall**: monthly rainfall against the 1991–2020 normal, season totals by year, and the last 90 days.
10. **How Reliable Are We?**: the live track record, the backtest on unseen years, comparisons with ECMWF, GFS, ICON, AIFS
    and GEM, checks against satellites and rain gauges, and a tool to look up any test day.

The site is in English, Sinhala and Tamil. On a phone four tabs show and the rest are under "More". Each card says where its numbers come from and whether it has been tested.

## How the testing stays honest

- **Split by date, never shuffled.** Train 1980–2018, validation 2019–2021 (early stopping only), and
  **test 2022 → latest**, which is untouched during development.
- **No look-ahead.** Each feature for day *t* uses only data up to the evening of *t*. A unit test changes
  all data after a date and checks that no earlier feature changes (`tests/test_pipeline.py`).
- **Same rows for everyone.** Model, climatology, a Markov-chain baseline (rain today × season),
  persistence and NWP are all scored on identical town-days.
- **Professional forecasts:** day-ahead runs from the Open-Meteo *Previous Runs* archive (from Jan 2024),
  summed to local days. They are scored yes/no at ≥ 1 mm, and the site explains why Brier is harsh on
  yes/no forecasts and shows CSI / POD / FAR too.
- **Independent truth first:** the headline score is against NASA's satellite rain (GPM IMERG), which no model learned from.
  Results are also checked against rain gauges, CHIRPS and ERA5. ERA5 flatters our model, because it learned from it.
- **Live ledger** (`predictions/ledger.csv`): each night's forecast for the 25 districts is saved before the day starts and
  never changed. It is scored the next day against IMERG and about 6 days later against ERA5.
- **Rules first:** each new test's rules and pass marks are written in `experiments/*/RULES.md` before any result.
- **Synthetic data can't leak out.** CI runs on synthetic data, and the publish step refuses anything
  trained on it.

**Known limitations**
- The training truth is ERA5 grid-cell rain (~25 km), not a gauge. It smooths out showers and underestimates extremes.
- The live inputs come from Open-Meteo's operational forecast API, because ERA5 is published ~5 days
  late. The training data is ERA5, so the two differ slightly; the ledger measures what that costs.
- Heavy rain is rare (~1% of town-days), so skill there is modest.
- "Feels like" is worked out (US heat index), not measured, and by day it is about 3 degrees too low against four lowland
  airports (`experiments/feels_like_v2`). A live test of correcting it runs until 20 January 2027 (`experiments/feels_like_live`).
- The air-quality number covers wide areas and cannot see smoke from one road, factory or fire (`experiments/school_air`).

## Repository layout

```
config/config.yaml        towns, thresholds, split dates, model settings
lankaweather/
  fetch.py                Open-Meteo ERA5 archive, Previous Runs (NWP), forecast API, NASA POWER
  features.py             leak-free features + next-day targets
  train.py                LightGBM, baselines, evaluation, production refit, REPORT.md
  predict.py              nightly forecast + append-only ledger + scoring
  build_site.py           site/data/*.json
  publish_hf.py           HF model repo + optional static Space
  synthetic.py            fake data with the real schema (CI only)
site/                     static site (vanilla JS, no build step)
.github/workflows/        ci, train (monthly), daily (nightly), pages, village_rain, landslide_warnings and the experiments
data/raw/                 cached data (committed; makes runs incremental)
models/ reports/ predictions/
```

## Setup (once)

1. Create the GitHub repo `X-355/lanka-weather` and push this code.
2. **Settings → Pages → Source: GitHub Actions.**
3. **Settings → Actions → General → Workflow permissions: Read and write.**
4. Hugging Face: create a **write** token, then add it as the repository secret `HF_TOKEN`.
   - Optional variables: `HF_MODEL_REPO` (defaults to `xi1514r/lanka-weather`; set it if your HF username
     is different) and `HF_SPACE_REPO` (set it to also publish the site as a static Space).
5. Run **Actions → Train model → Run workflow**.
   - The first full download is about 47 years × 25 districts. If Open-Meteo's free-tier limit stops it, the
     data so far is committed and the job ends without training. The nightly job keeps filling gaps, so
     run *Train model* again a day later. Each run stays within `max_weight_per_run` in the config.
6. After the first training, **Daily forecast** runs every evening at about 18:05 Sri Lanka time and redeploys
   the site. Forecasts are issued and locked between 18:00 and 22:00, the evening before the day they are for;
   a server starts the run on time, with GitHub timers as backups (a later run in the same evening never
   replaces the saved forecast, and runs after 22:00 are kept as "off-schedule" and scored separately, outside the headline scores).

## Run locally

```bash
pip install -r requirements.txt pytest
pytest -q
python -m lankaweather fetch        # real data (resumable)
python -m lankaweather train        # writes models/, reports/REPORT.md
python -m lankaweather predict      # tomorrow's forecast -> ledger + site/data/forecast.json
python -m lankaweather site         # site/data/*.json
cd site && python -m http.server    # open http://localhost:8000
```

To try it with no network, run `python -m lankaweather synthetic` before `train`, and `predict --offline`.
Delete `data/raw` before fetching real data.

## Data & credits

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0), including Copernicus ERA5 and
archived ECMWF, NOAA GFS and DWD ICON forecasts. Solar irradiance from the
[NASA POWER](https://power.larc.nasa.gov/) project. Town locations from [GeoNames](https://www.geonames.org/)
(CC BY 4.0), plus some main towns added by hand with approximate centres (marked in `config/places.csv`). District
boundaries from [MapSVG](https://mapsvg.com/maps/sri-lanka) via [svg-maps](https://github.com/VictorCazanave/svg-maps)
(CC BY 4.0). Official place names from the [Ministry of Home Affairs](http://www.moha.gov.lk:8090/lifecode/home), the school list checked
against the [Ministry of Education](https://moe.gov.lk)'s, and the official landslide warnings by the National Building Research
Institute (NBRI), published by the Disaster Management Centre. The site's footer lists every source. Not an official forecast: use the
[Department of Meteorology, Sri Lanka](https://www.meteo.gov.lk) and the
[Disaster Management Centre](https://www.dmc.gov.lk) for warnings.

MIT licence.
