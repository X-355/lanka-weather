# CHIRPS as a third independent referee — rules fixed before the result

Written 13 Dec 2026, before any CHIRPS data was downloaded or scored. Nothing below changes after the result.

## Why
The headline scores use ERA5, which the model learned from and which ECMWF makes. Two independent referees already
exist: NOAA rain gauges (thin after 2025) and NASA IMERG (satellite). CHIRPS is a third: satellite infrared blended
with rain-gauge records, on a 0.05° (~5 km) grid.

## Data
- CHIRPS v2.0 daily, final product (`chirps20GlobalDailyP05` on NOAA's ERDDAP mirror of the Climate Hazards Center
  files). Not v3: v3's daily split comes from ERA5 ('rnl') or IMERG ('sat'), so its days would not be independent of
  the other two referees. v2 is produced through 2026.
- Per district: the mean of all CHIRPS cells within ±0.125° of the district point (a ~25 km box, the scale the model
  and ERA5 work at). A rain day is ≥ 1 mm, as everywhere else.
- Days: CHIRPS days, as published. Any offset from Sri Lanka's calendar day affects every forecast equally.

## What is scored
Exactly the rows and forecasts already used for the IMERG and gauge referees, through the same code
(`lankaweather/verify.score_against`):
1. **strict** — the later days of the professional-forecast era, predicted only by fits on the earlier days
   (the same rows as the fair comparison): hybrid, Weather Lab alone, ECMWF as a calibrated probability, Markov.
2. **nwp_era** — all professional-forecast days with out-of-fold hybrid and ECMWF.
3. **all_years** — Weather Lab vs Markov on every test day (2022+) that CHIRPS covers.

Measures: AUC (ranking of rain days) with 95% bootstrap intervals resampling whole days, and the "adjusted skill"
(each forecast recalibrated the same way on the earlier half, scored on the later half).

## Verdicts (strict rows; written in advance)
For each pair — hybrid vs ECMWF, hybrid vs Weather Lab alone, Weather Lab alone vs ECMWF — on AUC:
- **confirms**: the 95% interval of the difference is entirely above 0;
- **no clear difference**: the interval includes 0;
- **contradicts**: the interval is entirely below 0.
If CHIRPS covers fewer than 400 strict rows or 60 days, the verdict is **not enough data** and nothing is claimed.

Results are published as they come, including if they contradict the IMERG and gauge results. The site's claims
change only if CHIRPS contradicts the hybrid's edge over ECMWF; then the site says so.

## Amendment, 13 Dec 2026 — before any CHIRPS data was obtained
NOAA's ERDDAP mirror refused GitHub's runners (HTTP 403), so no data was downloaded and nothing was scored. The data
now comes from the Climate Hazards Center's own CHIRPS v2.0 daily files at 0.25°: the 0.25° cell holding each
district point, which is the same ~25 km scale as the ±0.125° box above. Everything else is unchanged.

## Status, 13 Dec 2026 — paused, nothing scored
No CHIRPS data could be obtained from GitHub's servers: NOAA's ERDDAP copy refused them (HTTP 403) and the Climate
Hazards Center's server did not list the daily files where expected (HTTP 404). No data was downloaded and nothing was
scored, so these rules still stand unchanged for when the data can be fetched (for example, downloaded by hand).

## Note, 14 Dec 2026 — download address only
The Climate Hazards Center moved its files from `products/CHIRPS-2.0/` to `products/CHIRPS/v2.0/` (that was the 404).
Same CHIRPS v2.0 daily 0.25° files (`chirps-v2.0.YYYY.days_p25.nc`); only the address in `chirps_test.py` changes.
Nothing about the data, the rows or the scoring changes. The test is resumed with this fix, still unscored before it.

## Result, 14 Dec 2026 (reports/experiments/chirps.json)
Strict rows: 7,008 (292 days, 13 Jan–31 Oct 2026, 24 districts; Mullaitivu's 0.25° cell has no CHIRPS land value).
AUC: hybrid 0.854 (0.832–0.872), ECMWF calibrated 0.807 (0.782–0.828), Weather Lab alone 0.784, Markov 0.741.
- hybrid vs ECMWF: **confirms** (+0.047, 95% +0.037 to +0.057)
- hybrid vs Weather Lab alone: **confirms** (+0.070, +0.054 to +0.088)
- Weather Lab alone vs ECMWF: **contradicts** (−0.023, −0.045 to −0.002): the model alone is worse than ECMWF, as with IMERG and the gauges.
Adjusted skill (later half): hybrid 39% (33–44), ECMWF 28% (22–34). Rebuilt IMERG check matched the published numbers
(hybrid 0.899 vs 0.894 published). Note: the section labels inside the JSON say "NASA IMERG" because the scoring code
is shared; the truth used in the "chirps" block is CHIRPS.

## Monthly reruns, from 14 Dec 2026
The same test, unchanged, reruns automatically on the 22nd of each month (`.github/workflows/experiment_chirps.yml`),
after the Climate Hazards Center adds the previous month's final CHIRPS data, so the sample grows. Each run is
published as it comes (the site's CHIRPS tables always show the latest run; git history keeps every earlier one).
The 14 Dec result above stays recorded as the first look. If a later run no longer confirms the hybrid's edge over
ECMWF, the site shows that, as the rules above require.
