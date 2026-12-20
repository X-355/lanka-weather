# Landslide chance by DS division, tested against NBRO's real warnings: rules fixed in advance

**Fixed 21 Dec 2026, 03:40 Sri Lanka time, approved by the site owner (version 4 of the draft, revised four times with
him and an outside review before approval). Nothing below changes after this; a changed rule means a new, separately
labelled test.** Known when fixed: only counts of reports, warnings and incidents per year. No model had been fitted
and no score computed on this data. The draft history is in this folder's git log.

## Two separate claims
1. **Scientific claim (Part A):** for the DS divisions of the landslide-prone districts, rain that had already fallen by
   the decision time picks out the days with *recorded* landslide incidents better than NBRO's warning levels issued
   by that same time did, in 2023–2026.
2. **Operational claim (Part B):** a live system using rain so far **plus the rain forecast at the time** gives useful
   chances for tomorrow.

Part A tests claim 1 only. Passing Part A does not establish claim 2; only Part B can, and the site follows that
(see "What happens on the site"). Even a Part A pass says the model matched the *recorded* incidents better, not that
NBRO's warnings are wrong: warnings serve purposes (caution over a wider area, evacuation lead time) that this score
does not measure.

## Data (all already gathered)
- **Truth: recorded incidents.** DMC situation reports 2018–2026 (4,859 reports, text from the PDFs): every incident row
  of type landslide, cutting failure, rock fall or earth slip/slope failure, with its DS division and date.
  Rows saying "risk", "warning", "watch" or "evacuation" are not incidents and are left out. One label per DS and day:
  1 if at least one incident is recorded there that day. Duplicates across successive reports count once.
- **Benchmark: NBRO's warnings.** DMC landslide warning reports, table format (737 reports, 20 Jul 2020 – 15 Dec 2026):
  the level (1 yellow, 2 amber, 3 red) for each DS division, the message ID (with its update number) and the period
  it was valid.
  - **Same decision time for both sides: 16:00 Sri Lanka time on D−1.** NBRO's level for DS *s* on day *D* = the
    highest level among the warnings **issued at or before 16:00 on D−1** (issue time = start of validity) whose validity
    covers day *D*. NBRO's later updates (e.g. 18:00, 22:00, early morning) are not counted in the main comparison.
  - For reference only: NBRO's level **including every update issued up to 08:00 on D**. This gives NBRO more
    information than the model, so it is a harder benchmark; it is reported next to the main one.
  - **Missing reports are not treated as "no warning".** Each DS-day gets one of three states:
    *confirmed warning* (a report issued by 16:00 on D−1 lists the DS), *confirmed no warning*, or *unknown*.
    A day is *unknown*, for every DS, when the warning series around it has a gap: within a run of warnings, the
    message IDs' update numbers skip (a report is missing), or a warning lapses and the next report's update number
    does not restart. Days more than 3 days from any report are *confirmed no warning* only if the reports either
    side show the series ended and started again normally; otherwise *unknown*. **Unknown DS-days are left out of every
    comparison with NBRO** (models and NBRO scored on exactly the same DS-days), and how many were left out is reported.
  - Before the test, the warning list is also checked against an outside record: for at least one busy month and one
    quiet month in the test period, the owner compares it with NBRO's public Telegram channel (landslide_awareness).
    Missing reports found there are added (or the days marked unknown), and the check is reported.
- **Rain.** ERA5 **hourly** rain at each DS division's centre point (Open-Meteo archive, as the 3 Dec soil test), summed
  into the windows below.
- **Places.** Official DS boundaries (HDX COD-AB, 339 divisions). Unit = DS divisions in the 13 landslide-prone
  districts (`lankaweather.landslide.PRONE`).

## Amendment 1, 21 Dec 2026, 04:10 Sri Lanka time (approved by the owner; before any model or score)
Three hand checks of the situation-report reader failed the 10% mark (AUDIT.md). Nearly all mistakes were the wrong
DS within the right district on rows whose DS name is printed on another line; rows with the DS named on the same row
were right 48 of 49 times. So, from now on:
- **Incidents (label 1)** are only rows whose DS division is named **on the same table row** (and whose date is on that
  row or is the block's single nearby date), as read by `parse_sitreps_v2.py`.
- **Unknown truth:** for every other landslide-type incident row (DS not on its row, tie, unrecognised name, merged
  cell), each DS division named within 3 lines of it, and the DS it was nearest to, is marked **unknown** on that
  incident's date (if no date can be read, the report's date ± 3 days). If no DS can be named at all, every DS of its
  district is unknown that day. Unknown DS-days are left out of every score, for the models and NBRO alike.
- A fresh hand check of 100 random same-row incidents (seed 20261224) must show at most 10% wrong in DS or date before
  any model is fitted.
Nothing else changes.

## Before anything is fitted: checking the readers
The incident and warning tables are read by code from PDF text, so the readers can make mistakes. Before any model:
- 100 incident rows picked at random (seed 20261221) are checked by hand against the report text: DS right? date
  right? really an incident? 30 warning reports likewise (every DS and level).
- The error rates are published with the result. If more than 10% of incident rows are wrong in DS or date, the reader
  is fixed and re-checked on a fresh sample before going on.

## The models (fixed now)
Inputs, for DS division *s* and day *D*, using **only rain observed up to 16:00 Sri Lanka time on D−1**, the same
decision time as NBRO's counted warnings (so neither side knows rain the other could not have known):
- log(1 + rain in the 24 h to 16:00 on D−1), log(1 + rain in the 72 h to then), log(1 + rain in the 7 days to then),
  log(1 + rain in the 28 days before those 7 days);
- month (as sine and cosine of the day of year);
- one indicator per district (record-keeping differs by district).

- **Model A, baseline:** logistic regression (L2, C = 1, inputs standardised on the training days).
- **Model B, challenger:** LightGBM, the same inputs, settings fixed: 200 trees, learning rate 0.05, 15 leaves,
  minimum 50 rows per leaf, seed 20261221.
- For reference only: the same models **also given the observed rain from 16:00 on D−1 to the end of D**. This is a
  perfect-forecast scenario (ERA5 is a reconstruction made afterwards, not a forecast), so it shows only the most a rain
  forecast could add. It authorises nothing on the site.
- **Part B (separate test, its own pass mark): with a real forecast.** Model A or B (whichever passes Part A) plus the
  rain that was **actually forecast** at the time for 16:00 D−1 → end of D, taken from Open-Meteo's archive of past
  forecasts (the same forecast source the site uses), on the test days where that archive exists. Pass marks as Part A.
  Only if Part B passes may the site show a chance that uses forecast rain. This shows
  how much a good rain forecast could add; it is not part of the pass mark.

## Split
- **Training:** 1 Jan 2018 – 31 Dec 2022.
- **Test:** 1 Jan 2023 – 30 Nov 2026 (the newest situation reports may still be updated). Neither model sees these
  days while fitting. NBRO's warnings exist for the whole test period.

## Scores on the test days
- **Level-matched ranking.** NBRO has only four levels (none, yellow, amber, red); a smooth chance would win a ranking
  contest just by having more steps. So each model's chances are turned into the same four levels **used exactly as
  often as NBRO used them in the test period** (the same number of DS-days at red, at amber or above, and at yellow or
  above; set from the chances alone, never from the incidents). Then AUC of the model's 4 levels and of NBRO's 4 levels
  are compared, both against the recorded incidents. (The smooth-chance AUC is reported too, for reference only.)
- **Equal-effort comparison:** NBRO warned (level ≥ 1) on a certain number of DS-days in the test. Each model "warns" on
  its same number of highest-chance DS-days. Compared: share of incident DS-days caught (hit rate) and share of warned
  DS-days with an incident.
- **Brier skill** of each model against the calendar (each DS's training-period frequency for that month).
- 95% ranges: 2,000 bootstrap resamples of whole days, seed 20261221.

## Pass mark (Part A, for each model on its own; all comparisons with NBRO on the DS-days whose warning state is known)
1. At least 100 incident DS-days in the test.
2. Level-matched AUC(model) − AUC(NBRO): the lower end of its 95% range above 0.
3. In the equal-effort comparison, hit rate(model) − hit rate(NBRO): the lower end of its 95% range above 0.
4. Brier skill against the calendar above 0.

A tilt we keep on purpose, against us: NBRO's warnings also use the Met Department's forecast; ours use past rain only.

If both models pass, the simpler one (A) is used unless B's level-matched AUC is higher with its 95% range of the difference above 0.

## Extra check: Cyclone Ditwah (reference only, not part of the pass mark)
NBRO's landslide points layer "LSP_12_15_3PM BJ" (1,436 points, likely the post-Ditwah inventory): each DS gets 1 if it
has any point. For 25–30 Nov 2025, each DS's highest model chance and highest NBRO level are compared with this
(AUC and hits). Reported separately because it is one storm and the layer's dates are not recorded.

## What happens on the site
- **Part A passes, Part B does not (or is not run):** the Landslide Watch tab may show, for each DS division, the chance
  **based on rain that has already fallen** (to 16:00 today), labelled exactly that, experimental, with its test result.
  It does not use or claim to use the forecast.
- **Part B passes too:** the version with forecast rain may be shown instead, labelled with Part B's result.
  **NBRI's/DMC's official warnings are always shown first and above it.** It never says "safe".
- **Fail:** nothing new is shown as a forecast; the result is published on the "How Reliable Are We?" tab and in
  this folder.
- Either way: no household-level or building-level data is used or shown.

## Limits, stated now (and which way they push)
- **Against the model:** ERA5 rain at one point stands for a whole DS division and misses "pocket rainfall" (very local
  downpours, NBRO's Haldummulla paper); NBRO uses its own rain gauges; Part A gives the model no forecast.
- **Could favour the model:** NBRO warning reports missing from the record (handled by the "unknown" state, but not
  every gap may be detectable); reader mistakes that happen to fall more on warnings than on incidents.
- **Either way, size unknown:** incidents are what reached the DMC (small or remote slides are missed, cutting failures
  dominate, the date can be the report date); reporting may itself be more thorough where NBRO had warned, which would
  favour NBRO; warned people may have moved, so harm is avoided but the slide is still recorded or, if nobody was
  affected, not recorded at all.
The direction and size of these biases overall are not established. The result will say so, and will be read as
evidence about recorded incidents, not as a final verdict on either system.
