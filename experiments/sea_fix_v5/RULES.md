# Sea card fix, version 5: measured coastal winds and the MJO (rules fixed in advance)

Written 19 Dec 2026 and first saved at 23:06 Sri Lanka time (commit 86814e3), **before any measured station wind or MJO data was downloaded or
looked at**. Nothing below changes after. Builds on versions 1–4 (`experiments/sea_fix*/`). The site owner chose this
work on 19 Dec 2026 ("measured coastal winds test" and "MJO in the test").

## Why
Versions 1–4 all judged warnings against **ERA5 gusts**, a model estimate, and every version's rules said measured
coastal winds would be the final check. Version 2's "false alarms" may partly be days that really were windy at the
coast, or ERA5 may miss real windy days. This version asks two questions:
1. **M1, a truth check:** scored against *measured* wind, does the experimental Strong wind watch (version 2's method)
   do better or worse than against ERA5?
2. **M2, a new warning:** does a simple model that adds *today's measured coastal wind* and the *MJO* to the day-ahead
   gust forecast give a warning that passes the usual safety marks against measured wind?

**Already seen (disclosed):** versions 2–4's results against ERA5, including Test A (Jun–Sep 2025) and Test B
(Oct 2025 – Jan 2026) for the year-round watch. **Not seen:** any measured station wind, any MJO value.

## Data
- **Forecasts:** `experiments/sea_fix_v2/data/v2_daily.csv.gz`, unchanged (per coast point and Sri Lanka day: gust
  forecasts 1 and 2 days ahead, the model's own gust for today, ERA5 gust), 2024-01-01 to 2026-12-15.
- **Measured wind (new, `fetch_v5.py`):**
  - Airport reports (METAR), hourly, from the Iowa Environmental Mesonet archive: VCBI Katunayake, VCCC Ratmalana,
    VCCT Trincomalee (China Bay), VCCB Batticaloa, VCCJ Jaffna (Palaly), VCRI Mattala. Daily value = the highest
    reported **sustained** wind speed in the Sri Lanka calendar day (00:00–24:00), km/h; a day needs at least 12 reports,
    else it is missing.
  - Synoptic stations (NOAA GSOD, public AWS bucket, ids starting 434): daily maximum sustained wind (MXSPD), km/h.
  - **Station per coast point:** the nearest station within **30 km** that has a value on at least **70%** of the
    point's tuning days; an airport report is preferred over GSOD when both qualify. Points with no such station are
    left out and listed. If fewer than **4** points qualify, M1 and M2 are reported as "not enough measured data" and
    nothing else is concluded.
  - Gusts are not used (Sri Lankan stations rarely report them).
- **MJO (new):** the Real-time Multivariate MJO index (RMM1, RMM2) from the Bureau of Meteorology
  (`rmm.74toRealtime.txt`). The value used for a forecast made on day D is the one for **D − 1** (it is published about a
  day late, so this is what would really be known). If the file can't be downloaded, M2 is run without the MJO terms and
  that is reported.

## What counts as a "measured windy day"
For each coast point with a station: the station's daily measured wind at or above that station's threshold **w**.
**w** is set on the tuning days only, so that measured windy days are **as common as ERA5's very windy days**
(ERA5 gust ≥ 60 km/h) at that point on the same tuning days, with a floor of 2% of days (if ERA5's share is below 2%,
w is the station's 98th percentile). This keeps the measured events as rare as the earlier tests' events, so the same
pass marks mean the same thing.

## Periods (as versions 2–4)
- **Test A (clean for M2):** 1 Jun – 30 Sep 2025. Tuning: all days from 19 Jan 2024 to 31 May 2025.
- **Test B:** 1 Oct 2025 – 31 Jan 2026. Tuning: all days from 19 Jan 2024 to 30 Sep 2025.
- Seasons: southwest May–Sep, northeast Oct–Apr.

## M1: the Strong wind watch against measured wind
Version 2's method exactly (`experiments/sea_fix_v2/score_v2.py`: quantile maps, the 75% "Don't go out" threshold
chosen on the tuning period's ERA5 events at lead 1, the spell rule), fitted on each test's tuning period as above, then
scored against **measured windy days** at the points with a station, leads 1 and 2. Reported next to the same warnings
scored against ERA5 on the same point-days. M1 is a check of the truth, not a pass/fail of a new warning.

## M2: a warning from forecast + measured wind + MJO
For each season, one logistic regression pooled over the points with a station (scikit-learn `LogisticRegression`,
default C = 1.0, inputs standardised on the tuning days, `class_weight=None`), fitted on that season's tuning days with
**measured windy days** as the outcome. Inputs, all known when the forecast is made (day D, for day D + L):
1. the day-ahead gust forecast for day D + L at the point (lead L), quantile-mapped to ERA5 as in version 2;
2. **today's measured wind** at the station (day D), as its rank among the station's tuning days (0 to 1);
3. **RMM1 and RMM2** for day D − 1;
4. one indicator per point (its own baseline).
One model per lead (1 and 2) and season. **"Don't go out" threshold:** the highest chance, in 0.01 steps from 0.99 down
to 0.01, at which the lead-1 model catches at least **75%** of the tuning days' measured windy days of that season; the
same threshold is used at lead 2.

## Pass marks (M2; unchanged from versions 1–4)
At **both** leads, in **both** Test A and Test B: hit rate ≥ 70%, the lower end of its 95% interval (2,000 bootstrap
resamples of whole days, seed 20261219) ≥ 55%, and false-alarm share ≤ 60%. Also reported, deciding nothing:
M2 without the MJO terms, M2 without today's measured wind, "like yesterday" (warn when today's measured wind ≥ w), and
M2 scored against ERA5. East/north and west coasts are reported separately where they have stations.

## What happens to the card
Results are shown to the site owner before any change. If M2 passes, it is proposed for the card (as an experimental
watch, alongside the current one, with both results shown), for the points that have a station. If it fails, the card
stays as it is and the results are published. Either way, M1's finding about ERA5 versus measured wind is written up.
The Department of Meteorology's warnings, now shown first on the sea card, remain the official ones.

## Limits
Airports and synoptic stations are on land, up to 30 km from the sea point; measured land wind is weaker and more
sheltered than wind at sea, which is why events are set by each station's own rarity, not a fixed speed. Some points have
no station. METAR reports can have gaps. Few windy days fall in the northeast season, so Test B's intervals will be wide.
