# Sea card fix, version 6: result

**Verdict: FAILS.** The card stays as it is. Run once on 19 Dec 2026 at about 23:30 Sri Lanka time, after the rules were
saved (commit 2070a44, 23:20). Output: `reports/experiments/sea_fix_v6.json`. MJO: NOAA's real-time ROMI,
1,445 days (2023-01-01 to 2026-12-15), covering every needed day.

**Disclosure.** Before the real run, the scorer was dry-run to find bugs, with *random* numbers in place of the MJO but the
real forecasts and ERA5. That printed lead-1 hit and false-alarm rates for what is in effect the model without the MJO.
The rules were already saved and nothing was changed after; this is reported so nobody has to take it on trust.

## "Don't go out" (events: ERA5 gust ≥ 60 km/h; pass: hit ≥ 70%, lower 95% ≥ 55%, false alarms ≤ 60%, both leads)

| | Test A (Jun–Sep 2025), lead 1 | lead 2 | Test B (Oct 2025 – Jan 2026), lead 1 | lead 2 |
|---|---|---|---|---|
| **Version 6 (with MJO)** | **70.6%** (64–77), FA 43% ✅ | 62.9% (56–69), FA 51% ❌ | 68.9% (51–81), FA 42% ❌ | 47.3% (32–61), FA 55% ❌ |
| Same model, no MJO | 69.6% (63–76), FA 44% ❌ | 61.9% (55–69), FA 52% ❌ | 79.7% (63–90), FA 62% ❌ | 67.6% (48–82), FA 74% ❌ |
| Version 2 watch (on the card) | 86.1% (82–91), FA 63% ❌ | 84.5% (79–89), FA 64% ❌ | 86.5% (76–94), FA 71% ❌ | 71.6% (55–83), FA 76% ❌ |

Hit rate (95% interval), FA = false-alarm share. 194 events in Test A, 74 in Test B. Threshold: chance ≥ 0.39 (Test A,
southwest season), ≥ 0.13 (Test B, northeast season).

## What it shows (reading afterwards; none of this changes the verdict)
- **For the first time a version passes one test at one lead with false alarms under 60%**: Test A, lead 1. It misses at
  lead 2 (63%) and in Test B (69% at lead 1, just short; 47% at lead 2).
- **The MJO matters in the northeast season, not much in the southwest.** Its weights (standardised): Test A 0.06 and
  0.23, Test B 0.10 and **1.03**. In Test B it cut false alarms from 62% to 42% but cut catches from 80% to 69%.
- **The east and north coasts are the weak spot.** Version 6 caught 32% (Test A) and 44% (Test B) of very windy days
  there at lead 1, against 92% on the west coast. One pooled model mostly learns the west coast's monsoon gales.
- The trade-off seen in versions 2–4 is still there: fewer false alarms come with fewer catches.

## What next
Separate models for the east/north and west coasts (the east/north's windy days come from different weather), and the
measured-wind check that version 5 could not do without the Department of Meteorology's station records. Each would be
a new version with its rules written first.
