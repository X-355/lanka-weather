# Sea card fix v4 (one correction per monsoon + monsoon jet): result (18 Dec 2026)

Rules: `RULES.md` (committed before the jet data was downloaded). Scores: `reports/experiments/sea_fix_v4.json`.

**Verdict: neither test passed. The card does not change.**

- The archive has no day-ahead 850 hPa wind, so the fallback in the rules was used: the jet's strength **today**
  (model's own 850 hPa wind at 6 N, 77 E, known when the forecast is made).

## Test A: 2025 southwest monsoon (clean; maps from May–Sep 2024)
Jet gate chosen on 2024: warn only when today's jet ≥ **31 km/h** (keeps 83% of 2024's catches).

| 1 Jun – 30 Sep 2025 | v4 (gate) | v4, no gate | v2 | Card as now | "Like yesterday" |
|---|---|---|---|---|---|
| Caught, 1 day | **73.2%** (64.8–80.3) | 86.1% | 86% | 17% | 62% |
| False alarms, 1 day | **59.4%** | 59.3% | 63% | | 39% |
| Caught, 2 days | **69.6%** (60.1–77.8) | 83.5% | 85% | 16% | 53% |
| False alarms, 2 days | **60.8%** | 60.8% | 64% | | 50% |

Passes at 1 day ahead, fails narrowly at 2 days (69.6% caught, 60.8% false alarms). The season-only maps cut false
alarms a little (63% → 59%) while keeping catches; the jet gate cost catches without cutting false alarms.

## Test B: northeast season, Oct 2025 – Jan 2026 (maps from Oct 2024 – Apr 2025)
The tuning months had only **43** very windy point-days, so the thresholds chosen to catch 75% of them came out low
("Don't go out" from 51 km/h corrected). Caught 89% (1 day) and 78% (2 days), but **false alarms 83% and 84%**.
West coast: caught all 24, but 90% of its warnings were false alarms. East and north: caught 72% / 44%, false alarms
49% / 52%. Fails.

## What this means
- **Southwest monsoon:** one correction per season helps a little and is close to passing; the jet (as one point,
  today's value) adds nothing useful.
- **Northeast monsoon:** very windy days are rare, so a rule tuned to catch most of them warns far too often, above all
  on the sheltered west coast. Tuning on ERA5 alone cannot settle this.
- Next step stays the same: measured coastal winds, to see whether ERA5's gusts (the "truth" used in every test) are
  themselves too high on the west coast in the northeast monsoon.
