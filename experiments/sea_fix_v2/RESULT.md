# Sea card fix v2: result (17–18 Dec 2026)

Rules: `RULES.md` (committed before the data was downloaded). Scores: `reports/experiments/sea_fix_v2.json`.

**Verdict: did not pass, by its false-alarm limit. The card does not switch.** It now catches most very rough days.

## Test 1: clean, 2025 southwest monsoon (gust warnings; tuned 19 Jan 2024 – 31 May 2025)
Thresholds chosen in tuning: "Don't go out" at a corrected gust of 56.4 km/h; "Take care" at 47.0 km/h.

| 1 Jun – 30 Sep 2025 | Version 2 | Card as now | "Like yesterday" |
|---|---|---|---|
| Very windy days caught, 1 day ahead | **86%** (81–91%), 167 of 194 | 17% | 62% |
| Very windy days caught, 2 days ahead | **85%** (79–89%), 164 of 194 | 16% | 53% |
| False-alarm share (1 / 2 days) | **63% / 64%** (limit 60%) | 13% / 18% | 39% / 50% |

Fails only on the false-alarm limit (63% and 64% against 60%).

## Test 2: full card, Jun – Dec 2026 (already seen when version 2 was designed)
- Waves: pass at both leads (mean error 0.118 m and 0.116 m; card as now 0.242 m and 0.252 m).
- "Take care" or worse: caught 95% / 95%; CSI vs "like yesterday" −0.042 (−0.067 to −0.017) at 1 day (fails),
  +0.018 (−0.007 to 0.043) at 2 days (passes).
- **"Don't go out": caught 92% (87–95%) and 87% (81–92%); card as now 29%.** False-alarm share 59% (passes) and
  62% (fails the 60% limit).

## Exploratory, after the verdict
On Test 1's false-alarm days (1 day ahead), the median ERA5 gust was 53.3 km/h; 211 of 286 (73%) still reached
"Take care" level (≥ 50 km/h), and 22 (8%) were under 45 km/h. Most false alarms were rough days just short of the
"very rough" line, not calm days.

## What this means
Version 2 fixes the misses (86% caught on a season never seen, against 17% for the card as now), at the cost of about
six false alarms in every ten warnings. The rules set the false-alarm limit at 60% before testing; it was exceeded
narrowly, so the card does not switch on these rules. Whether a warning that catches nearly 9 in 10 very windy days but
is wrong 6 times in 10 should be shown, and how, is a decision for the site's owner, to be made openly, not by moving
the limit.
