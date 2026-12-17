# Is the "Sea for fishermen" card any good? (rules fixed in advance)

Written 17 Dec 2026, before any truth data for this test was downloaded. Nothing below changes after.

## What the card does
For 14 points a few km off the coast (Kalpitiya … Mannar, as in `site/assets/island.js`), it takes Open-Meteo's
forecasts (default models) of the day's **highest wave height** and **strongest wind gust**, for today and the next
two days, and shows a level: **Don't go out** (gusts ≥ 60 km/h or waves ≥ 2.5 m), **Take care** (gusts ≥ 50 km/h or
waves ≥ 1.5 m), otherwise **OK**.

## Forecasts tested
The same sources the card uses, as they were issued: Open-Meteo's archived earlier runs ("previous_day1/2" values:
the forecast made about 1 and 2 days before; the marine API for waves, the previous-runs API for gusts, default
models), hourly, turned into each Sri Lanka day's maximum. Period: every day from 15 Nov 2025 to 10 Dec 2026 that has
both forecast and truth at a point. Lead "1 day" = previous_day1, "2 days" = previous_day2.

## Truth
- **Waves:** ERA5 reanalysis waves (ECMWF, via Open-Meteo's `era5_ocean`), each Sri Lanka day's maximum at the same
  point. It is a model reconstruction of what the sea did, made with observations; not a buoy. (Satellite altimeter
  waves from Copernicus Marine will be added as a second check when registration is in place; they don't change this
  verdict.)
- **Gusts:** ERA5 hourly wind gusts at 10 m at the same point, daily maximum.
- A truth day's level uses the card's own thresholds.

## Rival
**Persistence:** "the sea will be like it was yesterday" (yesterday's ERA5 maximum used as the forecast for 1 day
ahead; the day before yesterday's for 2 days ahead). A forecast worth showing must beat this.

## Tests (each on its own)
1. **Wave height, 1 and 2 days ahead:** mean absolute error (m) of the forecast minus that of persistence, 95%
   interval from 2,000 bootstrap resamples of whole days. **Passes** if the interval is entirely below 0 at both
   leads. The typical error is reported plainly as the median absolute error ("usually within … m").
2. **Rough-sea warnings ("Take care" or worse), 1 and 2 days ahead:** on how many truly rough point-days did the
   card warn (hit rate), and how many of its warnings were false (false-alarm share); critical success index (CSI)
   minus persistence's CSI, 95% interval as above. **Passes** if the interval is entirely above 0 at both leads
   **and** the hit rate is at least 70%.
3. **"Don't go out" days:** reported (hits, misses, false alarms); too rare for a verdict.
The card's "Untested" tag comes off only if tests 1 and 2 both pass. Results are published whichever way they go.

## Limits
ERA5 is itself a model, and gusts near the coast are hard for any model; a pass says the card beats "like
yesterday" against the best reconstruction available, not that it is right every day. The Department of
Meteorology's sea area forecasts and warnings remain the official ones.
