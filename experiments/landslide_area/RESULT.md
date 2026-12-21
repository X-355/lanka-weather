# Result: landslide chance by DS division vs NBRO's real warnings (Part A)

Run 21 Dec 2026, ~05:25 Sri Lanka time, exactly as RULES.md (fixed 03:40) and Amendment 1 (04:10) say, after the data
summary (DATA_SUMMARY.md) was committed. Code: score.py. Numbers: reports/experiments/landslide_area.json.
**Not final yet:** the owner's outside check of the warning list against NBRO's Telegram channel is still to come.

## Verdict: did not pass. Neither model beat NBRO's warnings with luck ruled out.

Scored on 282,250 DS-days of the test period (1 Jan 2023 – 30 Nov 2026) whose truth and NBRO state are both known,
with **255 recorded landslide-type incident DS-days**. Left out: 1,392 DS-days of unknown truth, 8,078 of unknown NBRO
state. NBRO warned (level 1 or more) on 10,189 of the scored DS-days (amber or red 3,750; red 590).

| | Model A (simple) | Model B (LightGBM) | NBRO (issued by 16:00 the day before) |
|---|---|---|---|
| Level-matched ranking (AUC, 4 levels) | 0.642 | 0.596 | 0.617 |
| Difference vs NBRO (95% range) | +0.025 (−0.014 to +0.064) | −0.021 (−0.062 to +0.019) | |
| Incidents caught, same number of warnings | 31.8% | 22.7% | 27.1% |
| Difference vs NBRO (95% range) | +4.7 points (−3.1 to +12.7) | −4.3 points (−12.5 to +3.8) | |
| Warned DS-days with an incident | 0.79% | 0.57% | 0.68% |
| Brier skill against the calendar | +0.8% | −10.0% | |
| Pass mark met? | 2 of 4 (not the two against NBRO) | 1 of 4 | |

**In plain words:** the simple rain-only model (A) did slightly better than NBRO's 4 pm warnings on these records,
catching about 32 in 100 recorded incidents for the same number of warnings where NBRO's caught about 27, but the
95% ranges include zero, so the difference could be luck. It does not pass. The LightGBM model (B) did worse and
was worse than the calendar.

## For reference only (not part of the pass mark)
- **NBRO including its later updates (up to 08:00 on the day):** AUC 0.658, caught 35.6% of incidents. With its
  evening and night updates, NBRO did better than both models. Those updates use later rain and forecasts.
- **Perfect-forecast scenario** (models also given the day's actual rain, which no forecast knows): model A 0.650,
  caught 33.3%. Even a perfect rain forecast adds little at DS level: rain at one point per division is a rough guide
  to where a slope fails.
- **Smooth-chance AUC** (not comparable with NBRO's 4 levels): model A 0.828, model B 0.826. Rain clearly ranks
  risky days well; turning that into four warning levels loses much of it, for NBRO too.
- **Cyclone Ditwah (25–30 Nov 2025),** NBRO's 1,436 mapped landslides in 79 of the 204 DS divisions: AUC of the highest
  chance in each DS, model A 0.89, model B 0.84; NBRO's highest level issued by 16:00 the day before, 0.62. One storm
  only, and NBRO's warnings that week were also shaped by evacuation and later updates; it is a striking case, not
  evidence on its own.

## What happens now (as the rules say)
- **The site shows no new landslide chance.** The Landslide Watch stays as it is; NBRI's and the DMC's official
  warnings remain the ones to follow.
- The result goes on the "How Reliable Are We?" tab (to be shown to the owner first).
- **Part B** (with the rain forecasts actually made at the time) is not run; with Part A failed, it could not
  authorise anything on the site under these rules.
- The tables, readers and hand checks stay in the repo, ready for a new, separately labelled test if NBRI shares its
  landslide inventory (exact locations and dates) or the 2027 records arrive.

## Limits (see RULES.md; direction not established)
DMC incident records (report-based; cutting failures dominate; same-row rule keeps only part of them), one ERA5 grid
point per DS, NBRO warnings from DMC copies (2.8% of test DS-days unknown), Telegram completeness check pending.

## Correction note, 21 Dec 2026 ~17:20 Sri Lanka time (added after the result; the verdict above is unchanged)
DMC's reports from 5 Aug 2026 summarise incidents per district without DS names. Those district-days should have been
*unknown* under Amendment 1 but were scored as "no incident" (1,980 test DS-days). Rerun with them marked unknown,
labelled as done after the result: model A AUC difference +0.027 (−0.013 to +0.067), hit-rate difference +5.1 points
(−2.9 to +13.2). Still not a pass. Details: `correction_2026/NOTE.md`.
