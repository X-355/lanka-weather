# Landslide test v2 (district level): rules

**Status: APPROVED by the site owner on 21 Dec 2026 at 20:44 Sri Lanka time**, with the rule on dated records added as
the owner's last change. Approved before any v2 model was fitted, any chance saved or anything scored. Nothing in these
rules changes from now on; a changed rule means a new, separately labelled test.

History of this draft (all before any v2 model, save or score):
- 21 Dec 15:57: design agreed at DS-division level (pass marks option B).
- 21 Dec 20:28: owner's redesign at **district level**: DMC's situation reports stopped naming DS divisions on
  5 Aug 2026 (`experiments/landslide_area/correction_2026/NOTE.md`), so DS-level truth would be almost empty. The NBRI
  hazard map is **not** part of v2 (it needs NBRI clearance; if it comes, it is a separate test, v3), and v2 does not
  wait for it.
- 21 Dec 20:37: owner's decisions: minimum 100 landslide units; a fixed January progress report that decides nothing;
  date ranges of up to 3 days count as one event window; cutting failures count as in Part A, with "landslides and
  rock falls only" reported as a reference.
- 21 Dec 20:40: owner's decisions: **two models** recorded side by side from the same evenings, both fixed now (model 1,
  past rain only, is the main claim; model 2, past + forecast rain, the second claim); the "already seen" re-run comes
  back for model 1; NBRI's district ranking uses the level, then the share of the district's DS divisions at that
  level; how often each district was warned is reported.
- 21 Dec 20:43: owner's decision: the main AUC comparison uses the model's chances binned into NBRI's own steps
  (step-matched, as Part A did with levels); the model's full-detail ranking is reference only.
- 21 Dec 20:44: owner adds the rule on dated records from DMC or DesInventar (in "Truth" below), and **approves**.

## Why a v2
Part A (`experiments/landslide_area/RESULT.md`) did not pass: a rain-only model at DS level was close to NBRO's 16:00
warnings but not clearly better (corrected rerun: level-matched AUC difference +0.027, 95% range −0.013 to +0.067). v2
is a separate test with a fresh model and a **live record**, judged only on days that had not happened when the model
was frozen.

## The claims
There are **two models**, recorded side by side from the same evenings and judged separately against NBRI:
- **Model 1 (main claim): rain already fallen only** (IMERG), fitted on 2018 – Nov 2026.
- **Model 2 (second claim): rain already fallen plus the rain forecast**, fitted on Apr 2024 – Nov 2026 (the archive of
  individual forecast runs starts in March 2024, so it learns from far fewer landslide days).

For each model, two claims:
1. **Useful:** using only what was known by 16:00 Sri Lanka time the day before, it gives a chance of a reported
   landslide-type incident in a district the next day that is clearly better than the calendar and not clearly worse
   than NBRI's warnings issued by that same time.
2. **Better than NBRI (reported; does not by itself change the site):** it beats NBRI's 16:00 warnings with luck ruled
   out, by Part A's standard.

**Two models means two chances to pass by luck.** Each is judged at the 95% level on its own pass marks, so the chance
that at least one of them passes by luck alone is somewhat higher than for a single test. That is stated with any
result, and which model leads on the site is fixed below, before any result.

Even claim 2 would say the model matched *reported* incidents better, not that NBRI's warnings are wrong: warnings serve
purposes (caution over a wide area, evacuation lead time) this score does not measure.

## Places and days
The 13 landslide-prone districts (`lankaweather.landslide.PRONE`: Badulla, Colombo, Galle, Gampaha, Kalutara, Kandy,
Kegalle, Kurunegala, Matale, Matara, Monaragala, Nuwara Eliya, Ratnapura), HDX COD-AB boundaries. The basic unit is a
**district-day**; some are joined into **windows** (below). Both are called *units*. The record started on the first
saved evening; units from before it are never part of the verdict.

## Truth: DMC situation reports
Read from DMC's situation reports (`data/landslide_warnings/`) by the Part A readers: reader v2.2 for rows that carry
their own date (the layout before 5 Aug 2026), and the summary-row reader of `correction_2026/fix_truth.py` for the
district summary rows used since then.

**Landslide-type incident:** a row naming a landslide, cutting failure, rock fall, earth slip or slope failure, as in
Part A. Mentions as a *risk*, *warning*, *watch* or *threat* never count. The same incident in several reports counts
once.

**Episodes in summary rows.** Since 5 Aug 2026 each report repeats a district's row and its date range grows while the
episode lasts. An *episode* is all the summary rows of one district with the same start date; its range is the **widest
range seen in any report** read for the period (read at least 30 days after the period ends).

Each unit is then:
1. **Landslide day (1):** the district has a landslide-type incident dated to that single day: a row with its own single
   date (old layout), or an episode whose widest range is a single day.
2. **Landslide window (1):** an episode whose widest range is **2 or 3 days**, none of whose days is already a landslide
   day by rule 1. Those days form **one unit**: the model is scored on its **highest chance** over the window's days and
   NBRI on its **highest level** over the same days (each day's value as saved or issued by 16:00 the day before it). If
   a day in the range is already a landslide day by rule 1, the other days of the range are *unknown*.
3. **Unknown (left out for both sides):**
   - every day of an episode whose widest range is **more than 3 days**, unless that day is a landslide day by rule 1;
   - a landslide-type row whose date cannot be read: the report's date and the 3 days before, for that district;
   - a landslide-type row whose district cannot be read: that day, for every prone district named in that report;
   - a window that would overlap an earlier window of the same district: the later window becomes unknown.
4. **Not a landslide day (0):** every other district-day, including days with no DMC report at all (as in Part A).

**Dated records from DMC or DesInventar (owner's rule, 21 Dec 2026 20:44, word for word):** "If DMC (or DesInventar)
provides dated, district-level records of landslide-type incidents for the record period, they are used as truth for
the days they cover, read with the same definitions (landslide-type incidents only, risk mentions never count, single
days score as days, 2–3 day ranges as windows, longer ranges unknown). Where they and the situation reports disagree on
a day, the dated records are used and the differences are counted and reported. The source is decided before any
verdict-year scoring and does not depend on results."

**Reference truth, "landslides and rock falls only":** the same rules with only landslide, earth slip and rock fall
counting (not cutting failure or slope failure; a summary row counts if its hazard list names a landslide, earth slip or
rock fall). Reported next to the main score; it decides nothing. It will have far fewer events: in 2018–2025 about a
quarter of landslide-type rows were landslides or rock falls, the rest cutting failures.

**Reader checks (before fitting, and again before the verdict on the record period):**
- 100 random landslide units (seed 20261221 before fitting; 20280115 before the verdict), checked by hand against the
  report text: district and date (or window) right in at least 90%;
- 30 random summary rows checked for date range, widest-range episode and hazard type.

If a check fails, the reader is fixed and re-checked on a fresh sample before anything is fitted or scored.

## NBRI's warnings, rolled up to district level
From DMC's copies of NBRI's landslide warning reports, read as in Part A, using warnings **issued at or before 16:00 on
D−1** whose validity covers *D*. For district *d* on day *D*, NBRI gets two numbers:
- its **level**: the highest level (0 none, 1 yellow, 2 amber, 3 red) it gave any DS division of *d*;
- its **share**: the share of *d*'s DS divisions (of those in the 13 districts' boundary file) at that highest level.

**NBRI's ranking** of district-days orders them by level first, then by share at that level (for example, amber in 8 of
20 divisions ranks above amber in 2 of 20, and below any red). This gives NBRI credit for the detail in its warnings.
For a window, NBRI's value is its highest-ranked day in the window. Gaps in the warning series make the day *unknown* for every district, as in Part A;
unknown units are left out for both sides. NBRI's later updates (after 16:00 on D−1) are reported for reference only,
as in Part A. Each evening's save also records NBRI's levels as published by 16:00, as a check of the reconstruction;
where they differ, the reconstruction is used and the differences are counted.

## Inputs (for district *d*, target day *D*; everything known by 16:00 on D−1)
Model 1 uses inputs 1, 3 and 4. Model 2 uses all four.
1. **Rain so far:** NASA IMERG **Early** (V07, 0.1°), averaged over the IMERG cells weighted by their area inside the
   district. Windows ending 16:00 on D−1: the last 24 h, 72 h and 7 days, and the 28 days before those 7 days, each as
   log(1 + mm). (Early is the only IMERG run available in the evening; training uses the same Early archive. Each IMERG
   day is stored as its full total plus its 05:30–16:00 part, so windows ending 16:00 are exact.)
2. **Rain forecast:** ECMWF IFS HRES (9 km), the **00 UTC run of D−1** (ready around midday Sri Lanka time), from
   Open-Meteo's Single Runs API, averaged over its grid points inside the district: rain from 16:00 on D−1 to the end of
   D, as log(1 + mm). The live record and the training use this same run; nothing from later runs is used.
3. **Season:** sine and cosine of the day of year of *D*.
4. **District:** one indicator per district.

No hazard map (that is v3). No household, building, family or personal data from any source; any such field in any
file is dropped and listed in `DATA_NOTES.md`.

**Missing data on an evening:** if more than 2 of that day's 21 IMERG half-hour files (05:30–16:00), any of the last 7
IMERG days, or more than 3 of the 28 earlier days are missing, or the forecast run is missing, nothing is saved that
evening. Within those limits a rain window with missing pieces is scaled up by (pieces expected / pieces found), and the
line records how many were missing.

## The models (fixed now)
Both: logistic regression, L2 penalty, C = 1, inputs standardised on the fitting days, scikit-learn defaults otherwise.
Unknown days are left out of fitting; each day of a landslide window enters as a landslide day with weight
1 / (window length), so a window counts as one event.
- **Model 1:** inputs 1, 3, 4; fitted on district-days from **1 Jan 2018 to 30 Nov 2026**.
- **Model 2:** inputs 1–4; fitted on district-days from **1 Apr 2024 to 30 Nov 2026**.

Then both are **frozen**: coefficients, standardising values and cell weights are saved in
`data/landslide_v2_record/model.json` and committed before the first evening's save. Neither is refitted during the
record.

## Before freezing: checks (decide nothing, published)
1. The reader checks above.
2. **IMERG sanity:** 2024–2026 district rain from IMERG Early compared with ERA5 (correlation; share of days over 75 /
   100 / 150 mm). A large disagreement is investigated as a possible bug; the model above is not changed because of it.
3. **Forecast sanity:** the forecast compared with IMERG for the same days, as a bug check.

4. **"Already seen" re-run, model 1 only (labelled so):** model 1 fitted on 2018–2022 only and scored on 1 Jan 2023 –
   30 Nov 2026 exactly as the record will be scored (district level, windows, NBRI ranking, all reference numbers).
   These days have been looked at before (Part A), so this can neither pass nor fail anything; it shows early whether
   district-level rain has any edge, and is published before the first save. Model 2 has no such re-run: its fitting
   years are its only years.

## The live record (the only test that counts)
- **Saving:** every evening between **18:00 and 22:00 Sri Lanka time**, from the first evening after the model is
  frozen and these rules approved, one line is appended to `data/landslide_v2_record/chances.jsonl`: the save time,
  target day *D* (tomorrow), the IMERG files and forecast run used, and for each district the chance from model 1, the
  chance from model 2, and NBRI's level and share as published by 16:00. If only the forecast is missing, model 1 is
  saved and model 2 is marked missing for that evening (left out of model 2's score only). The line is committed to git before *D* begins; the commit
  time is the proof. A date is never saved twice, and nothing is saved outside 18:00–22:00. An evening with no save is
  **missing, not a miss**: its units are left out for both sides, and the number of missing evenings is reported.
- **Truth** is read at least 30 days after the end of each period, with the reader and rules above.
- **Owner check before the verdict:** one busy and one quiet month of NBRI's warnings compared against NBRI's public
  Telegram channel, as in Part A.

## Scoring
Each model is scored on its own units: those whose truth and NBRI value are known and whose saves for that model all
exist. Each model is compared with NBRI on exactly the same units.
- **Step-matched AUC (main comparison):** NBRI's *steps* are the distinct values of its ranking (level, then share)
  among the scored units, in order. The model's chances on the same units are binned into exactly as many steps, each
  step used exactly as often as NBRI's step of the same rank: the units with the lowest chances fill the lowest step,
  and so on (set from the chances alone, without looking at the truth; equal chances at a step boundary go to the lower
  step). Both sides are then scored on their steps: AUC, ties counting half. Main comparison: AUC(model's steps) −
  AUC(NBRI's steps). Each model is step-matched on its own scored units.
- **Reference only:** the model's full-detail AUC (its raw chances), and the Part A level-matched AUC (four levels
  used exactly as often as NBRI's levels, without share).
- **Equal-effort hit rate:** the model "warns" on as many highest-chance units as NBRI warned (level ≥ 1); share of
  landslide units caught by each.
- **Brier skill against the calendar:** calendar = each district's 2018 – Nov 2026 frequency of landslide days for that
  month. For a window, the chance of at least one landslide day is used for both (model: 1 − Π(1 − p); calendar
  likewise), since Brier needs a probability.
- **95% ranges:** 2,000 bootstrap resamples of whole days (a window goes with its first day), seed 20261221.
- Also reported (reference only): the "landslides and rock falls only" truth; NBRI with updates to 08:00 on D;
  reliability (do 10% chances come true about 10% of the time); counts of unknown units by cause; model 1 and model 2
  compared with each other on their shared units; and **how often each district was warned**: for each district, the
  share of scored units at NBRI level ≥ 1, ≥ 2 and 3, and the share each model "warned" at equal effort.

## Dates
- **Progress report every January (decides nothing):** on or after 15 January each year, on units up to 30 November of
  the year before: (a) the counts so far (landslide days, landslide windows, unknown units by cause, missing evenings
  for each model, reader check results), and (b) an early look at the pass-mark numbers of both models with their
  ranges, labelled "progress only, decides nothing". Nothing is changed because of it: not the model, the rules, the dates or the minimum. Its
  numbers are not a verdict and are not shown on the site as one.
- **Verdict:** for each model separately, on the first 15 January at which that model's scored units up to the
  previous 30 November include **at least 100 landslide units** (days plus windows). It uses all of that model's units
  from the first save to that 30 November. (Model 2 may reach 100 a little later if forecast runs were missing.)
- **Stop:** if 30 Nov 2031 passes with fewer than 100, the result is "too few events, no verdict".
- After a verdict, claim 2 may be checked again at each later January on all units so far, for as long as the record
  runs; each check is reported, and none changes the model.

**Likely timing (an estimate, not a rule):** in the 4½ months since DMC changed its layout (5 Aug – 20 Dec 2026), 15
single landslide days and 4 windows of 2–3 days could be placed; 11 longer episodes would be unknown. That period
normally holds 63% of a year's landslide days, so about **30 landslide units a year**: 100 after about 3.3 years, a
verdict around **January 2031**. (Single days only would be about 24 a year, 4.2 years.) If DMC returns to dated rows
(about 105 landslide days a year in 2018–2025), 100 would come in about a year: verdict around January 2028.

## Pass marks
The same pass marks apply to each model separately.

**Claim 1, useful (all four needed):**
1. At least 100 landslide units scored.
2. Brier skill against the calendar: lower end of the 95% range above 0.
3. Step-matched AUC(model) − AUC(NBRI): lower end of the 95% range above **−0.05**.
4. Equal-effort hit rate(model) − hit rate(NBRI): lower end of the 95% range above **−10 percentage points**.

In plain words: clearly better than the calendar, and if worse than NBRI at all, by no more than a small, fixed margin.
These margins are chosen now because with about 100 events the ranges are roughly ±0.06 in AUC and ±13 points in hit
rate; demanding "above 0" for usefulness would fail most genuinely useful models for lack of data.

**Claim 2, better than NBRI:** lower ends of the AUC and hit-rate differences both above 0, and Brier skill above 0.

## What happens on the site
- **Nothing changes during the record.** Saved chances are not shown as forecasts while the test runs; January progress
  reports are not shown as results.
- **Which model may be proposed (fixed now):** if model 1 passes claim 1, model 1 (whether or not model 2 also passes;
  model 2's result is reported next to it). If only model 2 passes claim 1, model 2, labelled as the second claim and
  with the note that two models were tested. If neither passes, neither.
- The proposed model's district chances may be put forward for the Landslide Watch tab, labelled experimental, with
  the test result, shown to the owner first. NBRI's and DMC's official warnings are always shown first and above it. It
  never says "safe".
- **Claim 2 passes too:** the result may say so, with its ranges.
- **Fail or too few events:** nothing new is shown as a forecast; the result is published on the "How Reliable Are
  We?" tab (shown to the owner first) and in this folder.

## Limits, stated now
- **Truth is reported incidents**, not all landslides, and cutting failures are most of them. DMC's new layout hides the
  day of most incidents, so long episodes (often the biggest rain spells) are left out as unknown, for both sides.
- **Windows** give both sides up to three chances to flag a landslide; level matching keeps the comparison fair, but a
  window is easier to "catch" than a single day.
- **District level is coarse:** NBRI warns DS divisions; rolled up, a district counts as warned if any one of its
  divisions is, which makes NBRI's district warnings frequent.
- **IMERG Early is satellite-estimated** and misses some very local downpours; ECMWF's 9 km forecast also misses local
  storms. NBRI uses its own rain gauges and the Met Department's forecast.
- **Model 2 trains on Apr 2024 – Nov 2026 only**: about 185 landslide days under the old layout plus the new-layout
  units, so it may fit worse than model 1 even if forecasts help. That is why it is the second claim.
- **Same detail for both in the main score:** NBRI is ranked by level and share; the model's chances are binned into
  exactly NBRI's steps, used exactly as often, so neither side gets a finer ranking in the main comparison. The model's
  finer, full-detail ranking is reported for reference only.
- **About 30 landslide units a year** under DMC's current layout: the verdict may take until about 2031, and the ranges
  will stay wide.
