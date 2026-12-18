# Sea card fix, version 4: one correction per monsoon, and the monsoon jet (rules fixed in advance)

Written 18 Dec 2026, about 09:20 Sri Lanka time, before the 850 hPa wind data (`fetch_jet.py`) was downloaded. Nothing
below changes after. Builds on versions 2 and 3 (`experiments/sea_fix_v2/`, `experiments/sea_fix_v3/`).

## The ideas (the site owner's, 17–18 Dec)
1. **One gust correction per monsoon.** Version 2 used one correction per place for the whole year, learned mostly from
   southwest-monsoon gales; in the northeast monsoon it then over-warned on the sheltered west coast (version 3's
   storm-season check: 75% false alarms, mostly Kalpitiya, Negombo, Chilaw, Mannar and Colombo in December–January).
2. **The low-level monsoon jet** (the Somali or Findlater jet, about 1.5 km up, at 850 hPa): when it strengthens, the
   southwest monsoon's gusts on the west and south coasts jump. Version 3's Bay of Bengal gate (one pressure difference)
   cut catches without cutting false alarms much.
3. The Madden-Julian Oscillation (MJO) is noted but **not** used here (it needs an outside index); it is for later.

**What was looked at before writing this:** version 2's and version 3's results, including version 3's storm-season
(Oct 2025 – Jan 2026) numbers for the year-round watch. No 850 hPa wind has been looked at.

## Seasons
- **Southwest monsoon season:** May–September. **Northeast season:** October–April.

## Version 4
For each coast point and lead (1 and 2 days), exactly version 2's method (quantile-mapped gust forecast and today's gust,
"Don't go out" and "Take care" thresholds chosen at lead 1 to catch 75% / 80% of the tuning period's events, the spell
rule), except:
- **Separate maps and thresholds for each season**, each fitted only on that season's tuning days.
- **Jet gate in the southwest monsoon season only:** the watch is given there only when the jet index for that day is at
  least **j**. The **jet index** is the daily mean 850 hPa wind speed at 6.0 N, 77.0 E (west-south-west of Sri Lanka, on
  the jet's path), from the same day-ahead forecasts (Open-Meteo previous-runs archive, lead 1 or 2 as for the gust).
  **Fallback, decided now:** if the archive has no day-ahead 850 hPa wind for most of the tuning period, the jet index
  is the model's own 850 hPa wind for *today* (the day the forecast is made; Open-Meteo historical-forecast archive),
  which is known at issue time. Whichever is used is reported.
- **j** is chosen on May–September 2024 (lead 1): the highest value in 1 km/h steps from 60 down to 0 at which the gated
  watch keeps at least **75%** of the ungated watch's catches of that season's very windy point-days.

## Test A (clean): 2025 southwest monsoon
Tuning: 19 Jan 2024 – 31 May 2025 (southwest-season maps from May–Sep 2024 only). Test: **1 Jun – 30 Sep 2025**, once,
leads 1 and 2, all 14 points. Events: ERA5 gust ≥ 60 km/h.
**Passes** if at both leads: hit rate ≥ 70%, lower end of its 95% interval (2,000 bootstrap resamples of whole days)
≥ 55%, false-alarm share ≤ 60%. Reported alongside: version 2, the card as now, "like yesterday", and version 4 without
the jet gate (for comparison only; it does not decide anything).

## Test B: northeast season, 1 Oct 2025 – 31 Jan 2026
Tuning: northeast-season maps from 1 Oct 2024 – 30 Apr 2025 only. Test once, leads 1 and 2, all 14 points; same events
and pass marks. Also reported for the east and north coasts (Arugam Bay, Batticaloa, Trincomalee, Mullaitivu, Point
Pedro) and the west coast (Kalpitiya, Chilaw, Negombo, Colombo, Beruwala) separately.
Disclosure: version 3 reported the year-round watch on these months, so these months have been seen for that watch;
version 4's season maps are new and nothing was tuned on these months.

## What happens to the card
Results are shown to the site owner before any change. If Test A and Test B both pass, version 4 is proposed to replace
the experimental wind watch, with both results on the card. If either fails, the card stays as it is and the results
are published. Measured coastal winds remain the final check.

## Limits
ERA5 gusts are a model estimate, not measured wind. One jet point is a simple summary of the jet. Few very windy days
fall in the northeast season, so Test B's intervals will be wide. The Department of Meteorology's sea area forecasts
and warnings remain the official ones.
