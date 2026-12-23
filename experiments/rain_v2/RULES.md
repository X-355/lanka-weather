# Rain model v2 (satellite rain as extra inputs): rules

**Status: APPROVED by the site owner on 23 Dec 2026 at 07:00 Sri Lanka time**, before anything was downloaded for
fitting, fitted, saved or scored. Nothing in these rules changes from now on; a changed rule means a new, separately
labelled test.

History: draft 23 Dec 06:58 (satellite rain as the training target, 180-day minimum). Owner's decisions 23 Dec 07:00:
(1) the **safe change**: keep ERA5 as what the model learns, add satellite rain only as inputs; (2) verdict on
**21 Nov 2028**; (3) approved.

## Why a v2
The live rain model (version 0.1.0+20261203, `models/`) learns "rain tomorrow" from **ERA5**, a reanalysis that smooths
rain over ~28 km boxes. Against NASA's satellite rain (IMERG) and real rain gauges its skill is lower than against ERA5
(`reports/REPORT.md`). Monthly retrains have not changed its skill (Brier skill 29.8% on 28 Nov, 29.7% on 3 Dec).
v2 asks one question: **does adding recent satellite rain to the model's inputs make it forecast real rain better?**

## The claims
1. **Main claim (raw model):** v2's chance of ≥ 1 mm tomorrow is more accurate than the current model's, judged by
   referees that **neither model learned from**: CHIRPS (main) and NOAA rain gauges (second).
2. **Second claim (what visitors see):** v2's hybrid (v2 + the same five global forecasts, refitted the same way) is more
   accurate than the current hybrid, judged the same way.

## What v2 is (fixed now)
- **Places:** the same 25 district capitals as the current model.
- **"Rain tomorrow" for training:** unchanged: ERA5 ≥ 1.0 mm, exactly as the current model.
- **Inputs:** exactly the current model's 85 inputs, **plus four** satellite inputs at the town, from NASA IMERG V07
  **Early** run daily files (the only run available by the evening save; training uses the same Early archive), mean of
  the 3×3 IMERG cells around the town (box as in `lankaweather/imerg.py`): the latest complete IMERG day before the save
  (the UTC day ending 05:30 Sri Lanka time on the day of the save, i.e. 2 IMERG days before the target day), and the 3-,
  7- and 30-day totals ending with it, each as log(1 + mm). Nothing else is added or removed.
- **Method:** the current training code and settings (LightGBM, same categorical inputs, same early stopping, same
  splits); only the four inputs are added.
- **Years:** the current model's splits: training 1980 – 2018, early stopping on 2019–2021, then the production refit
  as the current code does. IMERG starts in June 2000: before that the four inputs are missing, which LightGBM handles
  as "missing"; a day with missing IMERG in the live record is saved with the inputs missing in the same way.
- **Hybrid v2:** the current hybrid's form (logistic on logit(p) and the five forecasts), refitted on v2's chances in the
  same way and over the same period the current hybrid used (18 Feb 2025 – 27 Nov 2026).
- Then v2 and hybrid v2 are **frozen** (`models/rain_v2/`, committed before the first save) and **not retrained**
  during the record.

## Before freezing: checks (decide nothing, published)
1. IMERG Early download complete for all 25 towns, June 2000 – Nov 2026; missing days listed.
2. **"Already seen" backtest, labelled so:** v2 (fitted with the current splits) vs the current model on its test period
   (2022 – Nov 2026) against CHIRPS, gauges, IMERG and ERA5. These days have been looked at before, so this decides
   nothing.

## The live record (the only test that counts)
- **Saving:** every evening between 18:00 and 22:00 Sri Lanka time, as a separate step after the nightly forecast that
  can never delay or break it, one line per evening is appended to `data/rain_v2_record/chances.jsonl`: save time,
  target day, and for each town the chances from v2, hybrid v2, the current model and the current hybrid (the last two
  copied from that evening's ledger). Committed to git before the target day begins. A date is never saved twice; an
  evening with no save is **missing, not a miss**, for all four.
- **v2 is not shown on the site** during the record. The current model stays live.
- The current model's own live check (14 May 2027, `experiments/live_reliability/`) is untouched.

## Referees (never used for fitting)
- **CHIRPS (main):** daily CHIRPS ≥ 1.0 mm at the town's cell, as in `experiments/chirps` (final CHIRPS, read at least
  45 days after the month ends).
- **NOAA gauges (second):** GHCN-Daily and GSOD stations within 25 km of a town, as in `lankaweather/gauges.py`; a
  town-day is scored only if a station reported that day.
- IMERG and ERA5 scores are reported for reference only (v2 takes IMERG's past rain as input, and both models learned
  from ERA5).

## Scoring
On town-days where all four saved chances and the referee exist:
- **Brier score** of each; **main number = Brier skill of v2 over the current model** (1 − Brier(v2)/Brier(current)).
  Same for hybrid v2 over the current hybrid.
- 95% ranges: 2,000 bootstrap resamples of whole days, seed 20261223.
- Reference only: AUC, reliability (10-point bins), hit rate and false-alarm share at 50%, by season, by town, IMERG
  scores, and the number of missing evenings and unscored town-days.

## Dates
- **Verdict: on 21 Nov 2028** (owner's date), on every record day up to the last day with final CHIRPS by then
  (about 30 Sep 2028): close to two full years, both monsoons twice.
- If fewer than 180 days can be scored by then: "too few days, no verdict".

## Pass marks
**Main claim passes** if, against CHIRPS, Brier skill of v2 over the current model has the lower end of its 95% range
above 0, **and** against gauges it is not clearly worse (lower end above −0.02).
**Second claim passes** by the same test for hybrid v2 over the current hybrid.

## What happens on the site
- Nothing during the record.
- **Second claim passes:** hybrid v2 may be proposed to replace the current hybrid on the site, shown to the owner first,
  with the result on the "How Reliable Are We?" tab. The current model's results stay published.
- **Only the main claim passes:** v2 is reported as better raw but not proposed for the site.
- **Neither passes:** the result is published on the "How Reliable Are We?" tab; nothing changes.

## Limits, stated now
- **CHIRPS and IMERG are both satellite-based** (CHIRPS mostly infrared plus gauges, IMERG mostly microwave), so they are
  not fully independent; gauges are the fully independent referee, but there are few of them near the 25 towns.
- The model still learns from ERA5, which smooths rain; v2 tests only whether knowing recent satellite rain helps.
  Training on satellite rain itself would be a separate, later test.
- IMERG Early is a quick satellite estimate and misses some local downpours; before June 2000 there is none, so the
  model learns the satellite inputs from 2000 onwards only.
