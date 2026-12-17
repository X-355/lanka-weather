# Sea card fix: result (17 Dec 2026)

Rules: `RULES.md` (committed before the data was opened). Scores: `reports/experiments/sea_fix.json`.
Data: `data/sea_daily.csv.gz` (Open-Meteo archived earlier runs and ERA5, 14 coast points).

**Verdict: did not pass. The card does not switch.** The safety test ("Don't go out") failed.

## Split used
Open-Meteo's archived earlier-run wave forecasts begin about 17 Nov 2025, so the fallback split written in the rules
applied: **tuned on 15 Nov 2025 – 31 May 2026, tested once on 1 Jun – 15 Dec 2026** (2,716 point-days, 194 days).

## What the tuning chose
- Waves: the default source (equal best with Météo-France; ECMWF WAM and GFS-Wave worse), **quantile-mapped per
  point** (method D), lead 1 and 2. Gusts: straight-line corrected at all 14 points.
- Thresholds: "Don't go out" at k = 0.97 (2.42 m or 58.2 km/h, 76% of tuning very rough days caught);
  "Take care" at k = 0.98 (1.47 m or 49 km/h, 82% caught).

## Test months (June – December 2026)
| | Fixed | Card as now | "Like yesterday" |
|---|---|---|---|
| Wave error, 1 day ahead (mean, m) | **0.116** | 0.242 | 0.129 |
| Wave error, 2 days ahead (mean, m) | **0.116** | 0.252 | 0.203 |
| "Take care" or worse caught, 1 day | 94% (19% false alarms) | 86% | 91% |
| "Don't go out" caught, 1 day | **43%** (37–49%) | 29% | 65% |
| "Don't go out" caught, 2 days | **43%** (37–49%) | 29% | 52% |

1. Wave height: **passes** at both leads (fixed minus "like yesterday": −0.013 m [−0.022, −0.003] and −0.087 m
   [−0.100, −0.074]). Usually within 0.1 m.
2. Rough-sea warnings: fails at lead 1 (CSI 0.775 vs 0.829 for "like yesterday", difference −0.054 [−0.077, −0.032]);
   passes at lead 2.
3. "Don't go out": **fails** at both leads (hit rate 43%, needed 70%).

## Why (exploratory, after the verdict; not part of the test)
Of the 260 very rough point-days in the test months, **192 were very rough because of ERA5 gusts ≥ 60 km/h alone**,
54 because of waves alone, 14 both. On ERA5 gust ≥ 60 km/h days the forecast's median gust was 48.6 km/h against
ERA5's 63.7. On ERA5 wave ≥ 2.5 m days the forecast's median wave was 2.65 m against 2.6. Most were in the southwest
monsoon (June–September) at Hambantota (74) and Mannar (72).

So the waves are now fine; the gap is gusts, and it is a gap between two models (the forecast and ERA5's gust
estimate). Which is nearer to the wind fishermen actually meet can only be settled with measured wind.

## Next step (as the rules say: better truth, not more tuning)
Measured winds from the Department of Meteorology's coastal stations (Hambantota, Mannar, Galle, Trincomalee, …),
broadcast internationally every 3 hours, and from Mattala and Jaffna airports. Then decide, with new rules fixed in
advance, how the card should warn on wind.
