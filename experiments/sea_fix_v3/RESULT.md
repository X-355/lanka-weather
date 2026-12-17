# Sea card fix v3 (Bay of Bengal gate): result (18 Dec 2026)

Rules: `RULES.md` (committed before the forecast-pressure data arrived). Scores: `reports/experiments/sea_fix_v3.json`.
Data: `data/pressure_daily_gradient.csv.gz` (Open-Meteo day-ahead forecast pressure at Colombo and the central Bay).

**Verdict: neither test passed. The card does not change on these results.**

## The Bay gate
Chosen on June–September 2024: the watch is given in June–September only when the forecast Colombo-minus-central-Bay
pressure difference is at least **3.8 hPa** (keeps 78.5% of the 149 catches of 2024).

## Test A: 2025 southwest monsoon (clean)
| 1 Jun – 30 Sep 2025 | v3 (with gate) | v2 (no gate) | Card as now | "Like yesterday" |
|---|---|---|---|---|
| Very windy days caught, 1 day | **70.1%** (60.0–78.7) | 86% | 17% | 62% |
| False alarms, 1 day | **59.5%** | 63% | | 39% |
| Very windy days caught, 2 days | **67.0%** (57.0–75.9) | 85% | 16% | 53% |
| False alarms, 2 days | **62.6%** | 64% | | 50% |

Passes at 1 day ahead (just), fails at 2 days ahead, so fails. The gate cut false alarms only a little (63% to 60%)
while giving up many catches (86% to 70%). On 2025, Bay pressure did not separate "rough" from "very rough" days as
well as 2024 suggested.

## Test B: storm season, 1 Oct 2025 – 31 Jan 2026 (the watch as shown on the card)
- Caught 82% (68–92%) of very windy days at 1 day, 70% at 2 days; **false alarms 75% and 77%**. Fails.
- East and north coasts on their own: caught 56% (1 day) and 36% (2 days); false alarms 39% and 36%.
- Disclosure: this test uses no pressure, so the dry run of the scoring script (on made-up pressure, real gusts)
  showed these numbers before the official run. Nothing was tuned on them.

## Exploratory, after the verdict
Test B's false alarms (1 day ahead) were mostly on the **west coast**: Kalpitiya 44, Negombo 32, Chilaw 31, Mannar 25,
Colombo 23, and mostly in **December and January** (60 and 74). In the northeast monsoon the west coast is on the
sheltered side, but the watch's gust correction is one map per point for the whole year, learned mostly from
southwest-monsoon gales, so it lifts west-coast gusts too much in the northeast monsoon. A **season-specific
correction** (one map per point per monsoon) is the natural next step. Its first clean test can only be the coming
season (live record from now) or next year's.

## What this means for the card
Unchanged by these results. Per the rules, the storm-season record (Test B) should be shown on the card for
October–May, after the site owner has seen it.
