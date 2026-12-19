# Live reliability check: when the site says 70%, does it rain 70% of the time?

Written 19 Dec 2026, about 12:00 Sri Lanka time. **The verdict is run on 14 May 2027** (date set by the project
owner: after the whole northeast monsoon and the first inter-monsoon). Nothing below changes after today.

Idea from an outside review of the site (a ChatGPT evaluation shared by the owner's cousin, 19 Dec 2026): stop
arguing about backtests and ask the simple question of the forecasts that were locked before each day began.

## Data
- `predictions/ledger.csv`, the nightly ledger. Only rows with `issue_slot == "evening"` (saved 18:00–22:00 Sri Lanka
  time, the evening before). Off-schedule rows (GitHub's late timers) are left out.
- The published chance of ≥ 1 mm: `p_rain`. All 25 towns.
- Target dates from 29 Nov 2026 (the first evening saves) to 13 May 2027 inclusive. Rows not yet scored on
  14 May 2027 are left out and counted in the report.
- Nothing is refitted, recalibrated or dropped for this check.

## What counts as rain
- **Main check, NASA IMERG** (`obs_imerg` ≥ 1.0 mm): independent of every model in the forecast.
- **Second check, ERA5** (`obs_rain`): reported alongside. ERA5 is what the model learned from, so it flatters.

## What is reported
1. A reliability table, five bands of the published chance: 0–20%, 20–40%, 40–60%, 60–80%, 80–100%. For each band:
   number of forecasts, mean published chance, how often it rained, and a 95% interval for that share from a
   bootstrap that resamples whole days (towns on the same day are not independent), 2,000 resamples, seed 20261219.
2. Brier skill score against the calendar chances (`p_clim`), with the same day-bootstrap 95% interval.
3. The same table split by season: northeast monsoon (Dec–Feb) and first inter-monsoon (Mar–mid-May).
4. Colombo alone, as a table only: too few days for a verdict on one town.

## Pass marks (main check, IMERG)
- **Skill:** Brier skill against calendar chances above 0, with the lower end of its 95% interval above 0.
- **"70% means about 70%":** in every band with at least 100 forecasts, how often it rained is within
  10 percentage points of the mean published chance.
- Both must hold for "passed". If only the skill holds: "beats calendar odds, but the stated chances are off" and
  the report says which bands, in which direction.

## Already seen (disclosed, so nobody can say the rules were tuned to it)
On 19 Dec 2026, before writing these rules, a first look at 19 days (29 Nov–17 Dec, 475 forecasts, IMERG):
0–20% said 8%, rained 17%; 20–40% said 29%, rained 26%; 40–60% said 50%, rained 70%; 60–80% said 71%, rained 77%;
80–100% said 97%, rained 87%. Brier skill against calendar 35% (69% against ERA5). Mostly one wet spell; not a verdict.
These days stay in the 14 May 2027 check, as above. The pass marks were not chosen to make that look good or bad:
on that early look the 40–60% band (27 forecasts) would have missed by 20 points, but it has fewer than 100 forecasts.

## Afterwards
Results go in `RESULT.md` here, whichever way they go, and on the Forecast Checker tab with a link to this file.
