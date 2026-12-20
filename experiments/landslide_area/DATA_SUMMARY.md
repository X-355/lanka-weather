# Data summary, landslide area test (written before any model was fitted or any score computed)

Written 21 Dec 2026, ~04:55 Sri Lanka time, per RULES.md and Amendment 1. Only counts below; no model, no score.

## Places and days
- 204 DS divisions in the 13 landslide-prone districts (HDX COD-AB). Training 2018-01-01 – 2022-12-31, test
  2023-01-01 – 2026-11-30.

## Truth (data/landslide_events/truth_ds_day.csv.gz)
| Period | Incident (1) | Unknown (−1) | None recorded (0) |
|---|---|---|---|
| Training | 312 | 4217 | 367975 |
| Test | 273 | 1392 | 290055 |
Minimum required in the test: 100 incident DS-days — met.

## NBRO's warnings in the test period (data/landslide_warnings/nbro_states.csv.gz)
731 readable warning reports (message IDs), 149 reports unreadable, 188 unknown spans in all
(unreadable reports, skipped update numbers, episodes not starting at update 00/01; list in nbro_unknown_spans.csv).

| Level | Main (issued by 16:00 on D−1) | Reference (issued by 08:00 on D) |
|---|---|---|
| Unknown | 8160 | 7752 |
| 0 none | 272996 | 272002 |
| 1 yellow | 6659 | 7481 |
| 2 amber | 3303 | 3756 |
| 3 red | 602 | 729 |

## Rain
Hourly ERA5 (Open-Meteo archive, model era5) for all 50 grid cells covering the 204 DS centre points,
Nov 2017 – 15 Dec 2026: 500 of 500 cell-years (data/raw/era5_hourly_ds).

## Still open before the result is final
- The owner's outside check of the warning list against NBRO's Telegram channel (one busy, one quiet month).
