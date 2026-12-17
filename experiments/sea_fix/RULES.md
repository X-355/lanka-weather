# Fixing the "Sea for fishermen" card (rules fixed in advance)

Written 17 Dec 2026, about 20:40 Sri Lanka time, **before** the day-by-day data in `data/` (downloaded by
`fetch_sea_data.py`) had been opened or looked at. Nothing below changes after. The first test
(`experiments/sea_test/RULES.md`, result in `reports/experiments/sea_test.json`) failed; this is the fix and its test.

## The problem being fixed
Against the ERA5 reconstruction, the card's next-day wave forecast was worse than "same as yesterday", and its
**"Don't go out"** level caught only about 1 in 3 very rough days (123 caught, 238 missed). For a safety card, the
misses matter most.

## Data
`data/sea_daily.csv.gz`: for each of the card's 14 coast points and each Sri Lanka day, the highest wave height and
strongest gust forecast 1 and 2 days ahead (Open-Meteo archived earlier runs: the card's default source and, where the
archive has them, ECMWF WAM, Météo-France and NOAA GFS-Wave on their own), and ERA5's highest wave and gust that day
(the same truth as the first test).

## Split: tune on one period, test on another
- **Tuning period:** every day before 15 Nov 2025 that has data. Everything below is chosen using these days only.
- **Test period:** 15 Nov 2025 – 15 Dec 2026 (the months of the first test, which no fix was tuned on).
- **Fallback, decided now:** if the tuning period has fewer than 180 days of default-source forecasts at most points,
  tune on 15 Nov 2025 – 31 May 2026 and test on 1 Jun – 15 Dec 2026 instead. Whichever split is used is reported.

## Candidate fixes (this list is final)
For waves, each for lead 1 and lead 2 separately:
- **A. As now:** the default source, unchanged (the reference).
- **B. Best single model:** whichever of the four wave sources has the lowest mean absolute error in the tuning period
  (only sources with data for at least 80% of tuning point-days are eligible).
- **C. Bias-corrected:** a straight-line correction per point, truth ≈ a + b × forecast (least squares on tuning
  days), applied to the better of A and B in the tuning period.
- **D. Quantile-mapped:** per point, each forecast value replaced by the ERA5 value at the same rank in the tuning
  period (empirical quantile mapping, 1% steps, held at the ends), applied to the same source as C.

**Choice of wave method:** the one of A–D with the lowest tuning-period mean absolute error at lead 1.

For gusts (the card's other trigger), per point and lead: **E. as now** or **F. straight-line corrected** (as C);
the one with the lower tuning-period mean absolute error is used.

## Warning levels
"Take care" and "Don't go out" stay defined on the **truth** side exactly as before (waves ≥ 1.5 m or gusts
≥ 50 km/h; waves ≥ 2.5 m or gusts ≥ 60 km/h). On the **forecast** side, after the chosen corrections, the card warns
when corrected waves or gusts pass thresholds chosen in the tuning period:
- **"Don't go out":** the highest single scaling factor k (same for waves and gusts, from 1.00 down to 0.60 in
  steps of 0.01; forecast thresholds 2.5k m and 60k km/h) that catches at least **75%** of the tuning period's very
  rough point-days at lead 1.
- **"Take care":** the same way, catching at least **80%** of the tuning period's rough point-days at lead 1
  (thresholds 1.5k m and 50k km/h).
Safety first: a missed very rough day is worse than a false alarm, so the thresholds are chosen for catches.

## Tests on the test period (run once)
1. **Wave height:** mean absolute error of the fixed forecast minus that of persistence ("like yesterday", ERA5),
   95% interval from 2,000 bootstrap resamples of whole days, at leads 1 and 2. Reported; **passes** if entirely
   below 0 at both leads.
2. **Rough-sea warnings ("Take care" or worse):** hit rate and false-alarm share; CSI minus persistence's, interval as
   above. **Passes** if hit rate ≥ 70% at both leads and the CSI interval's upper end is above 0 at both leads
   (not clearly worse than "like yesterday").
3. **"Don't go out" (the safety test):** hit rate and false-alarm share at leads 1 and 2. **Passes** if the hit
   rate is at least **70%** at both leads, the lower end of its 95% interval (bootstrap of days) is at least 55%,
   and the false-alarm share is at most **60%**.
4. Also reported for comparison: the unchanged card (A + E, old thresholds) scored the same way on the same days.

## What happens to the card
- **Tests 2 and 3 pass:** the card switches to the fixed forecast and thresholds, with the test result on it. The
  "a day without a warning is not a safe day" line stays (no forecast is perfect), but the "missed 2 of every 3"
  wording is replaced by the new measured catch rate.
- **Test 3 fails:** the card does not show "Don't go out" as if it were reliable. It keeps the honest wording, and
  the next step is better truth (wave buoys or satellite altimeter waves, and the Department of Meteorology's
  coastal stations) rather than more tuning on the same data.
- Results are published whichever way they go.

## Limits
ERA5 is a model reconstruction, not a buoy; a fix tuned to ERA5 learns ERA5's view of the sea. Coastal gusts are
hard for any model. "Like yesterday" uses ERA5's own yesterday, which a fisherman doesn't have live, so it is a tough
rival. The Department of Meteorology's sea area forecasts and warnings remain the official ones.
