# Landslide v2: reader checks before fitting (21 Dec 2026)

Required by RULES.md ("Reader checks"), done before any model was fitted. Evidence: `reader_check_units.md`,
`reader_check_summary.md`, `reader_check_summary_2.md`; verdicts: `reader_check.csv`; code: `reader_check.py`.
The bar used for both checks is the rules' bar for units: at most 10% wrong.

| Check | Sample | Wrong | Result |
|---|---|---|---|
| 100 random landslide units, district and date | seed 20261221 | 3 (3%) | **passed** |
| 30 random district summary rows, date range, episode, hazard type | seed 20261222 | 3 (10%), one systematic date bug | **failed** (owner told) |
| Re-check after the fix: 30 fresh summary rows | seed 20261223 | 1 (3%) | **passed** |

**Units (passed).** Wrong: #3 (row with no date of its own got the next DS's date), #34 (row with no date of its own;
unclear, counted as wrong), #52 (an old-layout row dated "2025.01.16-21" was taken as one day). #52 showed a
systematic gap: old-layout rows that give several dates (ranges or lists) were treated as single days. RULES.md counts
only single-dated rows as days, so such rows now join the episodes and follow the window rules (2–3 days a window,
longer unknown). This changes which days are landslide days, not the rules.

**Summary rows (failed, fixed, re-checked).** All three errors were one bug in reading DMC's date cells: a range
crossing a month ("2026.09.18-10.22") was read as two days, and a range split over two lines ("2026.08.01 -" …
"2026.08.6") was read as three days (which had made a false 2–3 day window). District and hazard type were right in all
30. Fix: `summary_dates()` in `truth.py` (cross-month ranges, full end dates, dash at a line end with the end date on a
later line, single-digit days). Part A's `correction_2026/fix_truth.py` is left as it was published (see the note there).

**Re-check (passed).** One error: a hazard cell "Flood /Landslide" … "Risk" wrapped over three lines (with the DS count
in between) was counted as a landslide. Risk mentions never count, so the hazard words of a summary row are now joined
before the risk test (`hazard_text()` in `truth.py`). Checked on **all** 1,616 summary rows, not a sample: 34 rows change
verdict, every one a wrapped "Flood / Landslide Risk" (Nuwara Eliya 13, Matale 12, Kandy 9); none change the other way.

**Effect on the truth (counts only, no model or score):** landslide units 2018 – Nov 2026 by year after the fixes:
2018 63, 2019 79, 2020 75, 2021 72, 2022 108, 2023 148, 2024 94, 2025 63, 2026 23 (to 20 Dec); 21 windows.
