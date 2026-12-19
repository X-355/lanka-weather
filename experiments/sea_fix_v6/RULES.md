# Sea card fix, version 6: does the MJO help the Strong wind watch? (rules fixed in advance)

Written 19 Dec 2026, before any MJO data for this version was downloaded or looked at (the saved time is the commit
time of this file). Nothing below changes after. The site owner asked for this on 19 Dec 2026 after version 5 stopped at
"not enough measured data" (`experiments/sea_fix_v5/RESULT.md`).

## The question
The Madden-Julian Oscillation (MJO) is a pulse of cloud, rain and wind that travels east around the tropics every
30–60 days. When it sits over the Indian Ocean it can strengthen the monsoon winds around Sri Lanka. Does adding it to
the day-ahead gust forecast give a "Don't go out" warning that passes the safety marks?

## Already seen (disclosed)
Versions 2–4's results against ERA5 on the same test months (Test A: Jun–Sep 2025; Test B: Oct 2025 – Jan 2026).
Version 5's station coverage. The Bureau of Meteorology's RMM file (it ends 24 Feb 2024 and is not used here).
**Not seen:** any value of the index used here. The model below is new.

## Data
- Forecasts and truth: `experiments/sea_fix_v2/data/v2_daily.csv.gz`, unchanged (14 coast points; gust forecasts 1 and 2
  days ahead, the model's own gust for today, ERA5 gust).
- **MJO:** NOAA's **real-time** OLR MJO Index (ROMI: `https://psl.noaa.gov/mjo/mjoindex/romi.cpcolr.1x.txt`), its two
  components PC1 and PC2. The real-time index is used, not the standard OMI, because the standard one is smoothed with
  later days and would leak the future into a forecast test. The value used for a forecast made on day D is the one for
  **D − 1**. If the file can't be downloaded, or it does not cover both test periods and their tuning days, the test is
  reported as "no usable MJO data" and nothing else is concluded.

## Events (as versions 2–4)
A point-day is very windy when its ERA5 gust is at least 60 km/h. All 14 coast points.

## Periods (as version 4)
- **Test A:** 1 Jun – 30 Sep 2025. Tuning: 19 Jan 2024 – 31 May 2025, southwest-season days (May–Sep).
- **Test B:** 1 Oct 2025 – 31 Jan 2026. Tuning: 19 Jan 2024 – 30 Sep 2025, northeast-season days (Oct–Apr).

## The model (version 6)
For each season and each lead (1 and 2 days), one logistic regression pooled over the 14 points (scikit-learn
`LogisticRegression`, C = 1.0, inputs standardised on the tuning days), fitted on that season's tuning days. Inputs, all
known when the forecast is made (day D, for day D + L):
1. the day-ahead gust forecast for day D + L, quantile-mapped to ERA5 per point on the tuning days (version 2's maps);
2. the model's own gust for today (day D), quantile-mapped the same way (version 2's "today" map);
3. **MJO PC1 and PC2** for day D − 1;
4. one indicator per point.
**"Don't go out":** the highest chance, in 0.01 steps from 0.99 down to 0.01, at which the season's lead-1 model catches
at least **75%** of that season's tuning events; the same chance is used at lead 2.

## Pass marks (unchanged from versions 1–5)
In **both** Test A and Test B, at **both** leads: hit rate ≥ 70%, the lower end of its 95% interval (2,000 bootstrap
resamples of whole days, seed 20261219) ≥ 55%, and false-alarm share ≤ 60%.

## Also reported (deciding nothing)
- The **same model without the MJO** (inputs 1, 2 and 4 only). If version 6 passes but this one passes too, the MJO is
  not what made the difference, and the report says so.
- Version 2's watch on the same point-days.
- East/north (Arugam Bay, Batticaloa, Trincomalee, Mullaitivu, Point Pedro) and west (Kalpitiya, Chilaw, Negombo,
  Colombo, Beruwala) coasts separately.

## What happens to the card
Results are shown to the site owner before any change. If version 6 passes **and** does better than the same model
without the MJO, it is proposed for the card as the experimental Strong wind watch, with both results shown. Otherwise
the card stays as it is and the results are published.

## Limits
ERA5 gusts are a model estimate, not measured wind (version 5 found the free measured records too patchy to use). The
MJO index is one daily number pair for the whole tropics, a broad signal, not a local one. Few very windy days fall in the
northeast season, so Test B's intervals will be wide. The Department of Meteorology's warnings, shown first on the sea
card, remain the official ones.
