# Sea card fix, version 7: results so far

## Part 2, the clean test: live record running
The model was frozen on 19 Dec 2026 (commit eb12bb3, 23:29, before Part 1 was run): `data/sea_record/model_v7.json`,
fitted on 19 Jan 2024 – 15 Dec 2026. From the evening of 20 Dec 2026 the nightly forecast run saves its warnings for
tomorrow and the day after (`lankaweather/sea_record.py` → `data/sea_record/forecasts.jsonl`). A dry run on 19 Dec
tested the live inputs (Open-Meteo gusts, NOAA ROMI; ROMI's latest day was 15 Dec, within the rules' 3-day allowance)
without saving. **First verdict on or after 15 Oct 2027.** Only this part can change the card.

## Part 1, already seen (decides nothing)
Run once on 19 Dec 2026, about 23:30. Output: `reports/experiments/sea_fix_v7_seen.json`. Version 6's test periods,
whose results had been seen; it would **not** have passed even if it were clean.

| | Lead 1: hit (95%), false alarms | Lead 2 |
|---|---|---|
| Test A (Jun–Sep 2025, 194 events) | 68.6% (62–75), FA 42% | 60.3% (53–67), FA 52% |
|   east/north (25 events) | 36% caught, FA 47% | 28%, FA 59% |
|   west/south (169 events) | 73% caught, FA 42% | 65%, FA 52% |
| Test B (Oct 2025 – Jan 2026, 74 events) | 62.2% (44–75), FA 41% | 37.8% (24–51), FA 45% |
|   east/north (25 events) | 28% caught, FA 22% | 12%, FA 0% |
|   west/south (49 events) | 80% caught, FA 44% | 51%, FA 48% |

**What it shows:** separate models did not fix the east and north: about a third of their very windy days are caught,
as in version 6. The day-ahead gust forecasts themselves seem to miss the east and north coasts' windy days, so a
different input is needed there (for example the Bay of Bengal systems version 3 looked at, or measured wind). The
west/south group is the strongest any version has been at lead 1 (73–80% caught with 42–44% false alarms).
