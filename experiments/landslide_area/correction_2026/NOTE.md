# Correction found after the Part A result (21 Dec 2026, ~16:30 Sri Lanka time)

**What was wrong.** From 5 Aug 2026, DMC's situation reports stopped listing incidents by DS division: each district gets
one summary row ("10 DS Divisions", a combined hazard list such as "Cutting Failure / Flood / Heavy Rain / High Wind /
Landslide / Tree Fallen", a date range). Reader v2.2 dropped these rows, so their district-days were scored as "no
incident". Amendment 1 says an incident whose DS cannot be named makes every DS of its district *unknown* that day.
So the rules were applied incorrectly to Aug–Nov 2026. Found while planning Landslide test v2, not by looking at scores.

**The fix (`fix_truth.py`).** For every summary-layout district row that names a landslide-type hazard other than as a
"risk", all DS of that district are marked unknown on every day of its date range (271 rows; log in
`summary_rows.csv`). 1,980 test DS-days changed from 0 to unknown (Aug 74, Sep 542, Oct 246, Nov 1,118); no confirmed
incident changed; training days unchanged.

**Rerun (`rescore.py`, Part A's score.py unchanged except the truth file and output path):**
`reports/experiments/landslide_area_corrected_2026.json`. Approved by the owner, 21 Dec 2026.

| | Official | Corrected truth |
|---|---|---|
| DS-days scored | 282,250 | 280,552 |
| Model A level-matched AUC vs NBRO | 0.642 vs 0.617 | 0.644 vs 0.618 |
| Difference (95% range) | +0.025 (−0.014 to +0.064) | +0.027 (−0.013 to +0.067) |
| Incidents caught, model A vs NBRO | 31.8% vs 27.1% | 32.2% vs 27.1% |
| Difference (95% range) | +4.7 (−3.1 to +12.7) points | +5.1 (−2.9 to +13.2) points |
| Model A Brier skill | +0.8% | +0.8% |
| Model B AUC difference (95% range) | −0.021 (−0.062 to +0.019) | −0.019 (−0.059 to +0.021) |

**Verdict unchanged: did not pass.** This rerun was made after the result had been seen, so it is reported next to the
official result and does not replace it.

**Known limitation, found 21 Dec 2026 (Landslide v2 reader check; this correction is not rerun):** `fix_truth.py`
misreads two kinds of date cell in DMC's summary rows: ranges that cross a month ("2026.09.18-10.22", read as 10 and
18 Sep) and ranges broken over two lines ("2026.08.01 -" … "2026.08.6", read as 1–3 Aug). So some of the 1,980
"unknown" DS-days above fall on the wrong days, and some Sep–Oct days that should be unknown stayed "no incident".
It affects a few weeks in three districts, both sides alike; the official Part A verdict is not touched either way.
Landslide v2 uses a fixed date reader (`experiments/landslide_v2/READER_CHECK.md`).
