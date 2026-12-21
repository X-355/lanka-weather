# Landslide test v2: rules (DRAFT, not yet approved)

**Status: draft for the site owner's approval, 21 Dec 2026.** Nothing is fitted, frozen, saved or scored under these
rules until the owner approves them in writing; the approved version is then copied to `RULES.md` with its time, and
nothing in it changes after. A changed rule after that means a new, separately labelled test. Items marked
**[FILL]** depend on the NBRI hazard map, which has not arrived; they are filled in from the map's *contents and
coverage only* (never from any landslide record) and shown to the owner before approval.

Design agreed with the owner on 21 Dec 2026 (15:57): pass marks option B, wait for the hazard map before the record
starts, IMERG backfill may start now, inputs as proposed.

## Why a v2
Part A (`experiments/landslide_area/RESULT.md`, 21 Dec 2026) did not pass: a rain-only model at DS level was close to
NBRO's 16:00 warnings (level-matched AUC 0.642 vs 0.617; 31.8% vs 27.1% of incidents caught) but not clearly better.
Likely reasons: one coarse ERA5 point (~28 km) per DS division, no information on where the unstable slopes are, few
events, noisy truth. Part A stays published as it is. v2 is a separate test with a fresh model and a **live record**,
so it is judged only on days that had not happened when the model was frozen.

## The claims
1. **Useful (decides the site):** rain already fallen on a DS division's landslide-prone ground, by 16:00 Sri Lanka time
   the day before, gives a chance of a recorded landslide incident there the next day that is clearly better than the
   calendar and not clearly worse than NBRI's warnings issued by that same time.
2. **Better than NBRI (reported, decides nothing on the site by itself):** the same model beats NBRI's 16:00 warnings
   with luck ruled out, by Part A's standard.

Even claim 2 would say the model matched *recorded* incidents better, not that NBRI's warnings are wrong: warnings
serve purposes (caution over a wider area, evacuation lead time) this score does not measure.

## Places
The 204 DS divisions of the 13 landslide-prone districts (HDX COD-AB boundaries, `config/ds_divisions.*`,
`lankaweather.landslide.PRONE`), as in Part A, **except** any division whose area is less than half covered by the
hazard map, which is left out of v2 (decided from map coverage alone, before fitting). **[FILL: list of divisions left
out, if any.]**

## Inputs (for DS division s, target day D, all known by 16:00 Sri Lanka time on D−1)
1. **Hazard share H(s):** the fraction of the division's area in NBRI's two highest landslide hazard classes
   **[FILL: confirm the exact class names in the files. NBRI's published district maps (nbro.gov.lk, "Landslide
   Maps", seen 21 Dec 2026) rank four classes, highest first: "Landslides are most likely to occur", "Modest level of
   landslide hazard exists", "Landslides can be expected" (slight danger), "Landslides not likely to occur"; the two
   highest are therefore the first two]**, computed on the mapped part of the division. Fixed per division.
2. **Rain on the hazardous ground:** NASA IMERG **Early** run (V07, 0.1° ≈ 11 km; `lankaweather/imerg_grid.py`), for
   each division averaged over the IMERG cells weighted by the area of the two highest hazard classes in each cell
   inside the division. A division with no area in those classes uses all of its area instead.
   Windows, all ending 16:00 on D−1: the last 24 h, the last 72 h, the last 7 days, and the 28 days before those 7
   days (soil wetness). Each enters as log(1 + mm).
   - Why Early: it is the only IMERG run available in the evening; training uses the same Early archive so the model
     sees in training what it will see live.
   - Exact windows: IMERG days run 05:30–05:30 Sri Lanka time, so each day is stored as the full-day total plus the
     05:30–16:00 part (21 half-hour files); every window ending 16:00 is then exact.
3. **H × log(1 + 72 h rain):** lets the same rain matter more where more ground is hazardous.
4. **Season:** sine and cosine of the day of year of D.
5. **District:** one indicator per district (record-keeping differs by district), as in Part A.

No forecast rain (Part A: even a perfect forecast added little at DS level). No household, building, family or
personal data is used; any such layer in the hazard files is dropped and listed in `DATA_NOTES.md`.

## The model (fixed now)
Logistic regression, L2 penalty, C = 1, inputs standardised on the fitting days, scikit-learn defaults otherwise.
- **Truth for fitting:** `data/landslide_events/truth_ds_day.csv.gz` (Part A's reader v2.2 and Amendment 1: incidents
  only where the DS is named on the same table row; unknown DS-days left out), 1 Jan 2018 – 30 Nov 2026.
- **Fitted once** on all of those days, then **frozen**: every coefficient, the standardising means and spreads, the
  hazard shares and the cell weights per division are saved in `data/landslide_v2_record/model.json` and committed
  **before the first evening's save**. It is never refitted during the record.

## Before freezing: checks (these decide nothing, but are published)
1. **Hazard files:** every file is listed with what it holds; any household/building/personal layer is dropped and
   named in `DATA_NOTES.md`; coverage of each division is reported. NBRI is credited; the files stay research-only
   and are **not** committed to the public repo unless NBRI agrees (only per-division shares and cell weights, which
   are derived numbers, are committed, after the owner approves that too).
2. **IMERG sanity:** for 2018–2026, the IMERG Early division rain is compared with Part A's ERA5 rain (correlation,
   share of days over 75 / 100 / 150 mm). A large disagreement is investigated as a possible fetching bug before
   freezing; the model above is not changed because of it.
3. **Already-seen re-run (labelled so):** the same model fitted on 2018–2022 only and scored on 2023 – Nov 2026 exactly
   as Part A was scored, next to Part A's numbers. These days have been looked at already, so this can neither pass
   nor fail v2; it only shows early whether the hazard map and IMERG seem to help.

## The live record (the only test that counts)
- **Saving:** every evening between **18:00 and 22:00 Sri Lanka time**, from the first evening after the model is
  frozen and these rules approved, a step in the nightly run appends one line to
  `data/landslide_v2_record/chances.jsonl`: the save time, the target day D (tomorrow), the IMERG files used, and for
  each division the chance. The line is committed to git before D begins; the commit time is the proof. A date is
  never saved twice; saves outside 18:00–22:00 are not made. An evening with no save is **missing, not a miss**, and
  the number of missing evenings is reported.
- **Missing rain data that evening:** if more than 2 of today's 21 half-hour files (05:30–16:00) are missing, or any of
  the last 7 IMERG days, or more than 3 of the 28 earlier days, nothing is saved that evening. Within those limits a
  window with missing pieces is scaled up by (pieces expected / pieces found); the line records how many were missing.
- **NBRI's warnings, same moment:** the same evening's line also records NBRI's level for each division from the
  DMC landslide warning reports published by 16:00 (as a check). The level used for scoring is reconstructed afterwards
  exactly as in Part A (highest level issued at or before 16:00 on D−1 whose validity covers D; gaps in the message
  series mark days *unknown*, left out for both sides). Where the saved and the reconstructed level differ, the
  reconstructed one is used and the differences are counted and reported.
- **Truth:** DMC situation reports for the target days, read with Part A's reader v2.2 and Amendment 1 rules (same-row
  incidents count; unclear rows make DS-days *unknown*, left out for both sides), **no earlier than 30 days after the
  end of the scoring period**, so late corrections are included.
- **Before the verdict:** a fresh hand check of 100 random same-row incidents from the record period (seed 20280101)
  must show at most 10% wrong in DS or date; and the owner checks one busy and one quiet month of NBRI's warnings
  against NBRI's public Telegram channel, as in Part A. If the reader fails, it is fixed and re-checked on a fresh
  sample before any score.

## Scoring (on target days of the record whose truth and NBRI state are both known)
- **Level-matched AUC:** the model's chances are turned into four levels used exactly as often as NBRI used none /
  yellow / amber / red on the scored DS-days (set from the chances alone); AUC of those levels vs AUC of NBRI's levels,
  both against recorded incidents.
- **Equal-effort hit rate:** the model "warns" on as many highest-chance DS-days as NBRI warned (level ≥ 1); share of
  incident DS-days caught by each.
- **Brier skill against the calendar:** calendar = each division's 2018 – Nov 2026 incident frequency for that month.
- **95% ranges:** 2,000 bootstrap resamples of whole days, seed 20261221.
- Also reported (reference only): Part A's frozen model A on the same DS-days (ERA5, computed afterwards); smooth-chance
  AUC; share of warned DS-days with an incident; reliability (do 10% chances come true about 10% of the time).

## Dates
- **First verdict:** on or after **15 Jan 2028**, on target days from the first save to **30 Nov 2027**, if there are
  at least **100** incident DS-days with known truth and NBRI state.
- **Too few events:** if fewer than 100, no verdict; the record continues and the verdict is taken on or after 15 Jan
  of the next year on all days to 30 Nov of the previous year, until 100 are reached or **30 Nov 2029**, whichever
  comes first. If 30 Nov 2029 arrives with fewer than 100, the result is "too few events, no verdict".
- Claim 2 may be checked again at each later 15 January (on all days so far) for as long as the record runs; each
  check is reported, and none changes the model.

## Pass marks
**Claim 1, useful (all four needed):**
1. At least 100 incident DS-days scored.
2. Brier skill against the calendar: lower end of the 95% range above 0.
3. Level-matched AUC(model) − AUC(NBRI): lower end of the 95% range above **−0.05**.
4. Equal-effort hit rate(model) − hit rate(NBRI): lower end of the 95% range above **−10 percentage points**.

In plain words: clearly better than the calendar, and if it is worse than NBRI at all, by no more than a small, fixed
margin. These margins are chosen now because with about 100 events the ranges are roughly ±0.06 in AUC and ±13 points
in hit rate (Part A had ±0.04 and ±8 with 255 events); demanding "above 0" for usefulness would fail most genuinely
useful models for lack of data.

**Claim 2, better than NBRI:** items 2–4 of Part A's pass mark: lower ends of the AUC and hit-rate differences both
above 0, and Brier skill above 0.

## What happens on the site
- **Nothing changes during the record.** Saved chances are not shown as forecasts while the test runs.
- **Claim 1 passes:** v2's chances may be *proposed* for the Landslide Watch tab, labelled experimental, "based on rain
  already fallen by 4 pm", with the test result. Because the inputs are derived from NBRI's hazard map, it is shown
  only **with NBRI's written permission**, crediting NBRI, and only after the owner has seen the page. NBRI's and DMC's
  official warnings are always shown first and above it. It never says "safe".
- **Claim 2 passes too:** the result may say so, with its ranges.
- **Fail or too few events:** nothing new is shown as a forecast; the result is published on the "How Reliable Are
  We?" tab (shown to the owner first) and in this folder.

## Limits, stated now
- **Truth is recorded incidents**, not all landslides: small or remote slides are missed, cutting failures dominate,
  the same-row rule keeps only part of them, and reporting may be more thorough where NBRI had warned (favours NBRI).
- **IMERG Early is satellite-estimated** and misses some very local downpours; it can under- or over-estimate heavy
  rain over hills. NBRI uses its own rain gauges.
- **The hazard map is static**: it does not know about new cuttings, roads or recent slides.
- **NBRI's warnings use the Met Department's forecast**; v2 uses past rain only (a tilt against the model, kept on
  purpose).
- **About 65 incident DS-days a year** means the verdict may wait until 2029, and even then the ranges stay wide.
The overall direction of these biases is not established; the result will be read as evidence about recorded
incidents, not a final verdict on either system.
