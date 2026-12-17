# Sea card fix, version 2 (rules fixed in advance)

Written 17 Dec 2026, about 22:15 Sri Lanka time, before the new data below was downloaded. Nothing below changes after.

## Why a version 2
Version 1 (`experiments/sea_fix/`) failed its safety test: "Don't go out" caught 43% of very rough days (needed 70%).
Looking afterwards (`experiments/sea_fix/RESULT.md`), three things went wrong, and this version addresses each:
1. **Wrong season to learn from.** Version 1 was tuned on Nov 2025 – May 2026 (almost no southwest monsoon) and tested on
   Jun – Dec 2026, when 258 of 260 very rough days fell. Here, every tuning period must contain at least one southwest
   monsoon (June–September), and so must every test period.
2. **A gust correction that shrinks extremes.** A straight-line fit pulled big gusts towards the average. Here gusts are
   corrected by quantile mapping (as waves were in version 1, which worked).
3. **Monsoon rough spells were ignored.** Very rough sea comes in spells (21 days in a row at Hambantota in 2026). Here a
   spell rule uses what is known about *today* when warning for tomorrow.

**Honesty note.** The version 1 test months (Jun – Dec 2026) were looked at to find these problems. A test on them alone is
therefore not clean. So version 2 has a **clean test** on a season nobody has looked at (the 2025 southwest monsoon), and
a **full-card test** on Jun – Dec 2026, labelled as already seen. The card switches only if **both** pass.

## Data
- Existing: `experiments/sea_fix/data/sea_daily.csv.gz` (wave forecasts from Nov 2025, ERA5 waves and gusts).
- New (`fetch_v2.py`, per coast point, each Sri Lanka day's maximum): gust forecasts 1 and 2 days ahead
  (Open-Meteo previous-runs archive, default models; archived from about 19 Jan 2024), the model's own gust for **today**
  (Open-Meteo historical-forecast archive, default models), ERA5 gusts from 2024, and the model's own wave height for
  **today** (Open-Meteo marine, default source, from Nov 2025).
- Truth everywhere: ERA5, as in the earlier tests ("very rough" = ERA5 waves ≥ 2.5 m or gusts ≥ 60 km/h; "rough" =
  waves ≥ 1.5 m or gusts ≥ 50 km/h).

## Method (the same in both tests; only the tuning period differs)
For each coast point and each lead (1 and 2 days):
- **Gust forecast:** quantile-mapped to ERA5 gusts on the tuning period (per point, 1% steps, held at the ends).
- **Today's gust:** quantile-mapped the same way, with its own map.
- **Waves (full-card test only):** exactly version 1's choice: default source, quantile-mapped per point, tuned on
  15 Nov 2025 – 31 May 2026. **Today's wave** gets its own map on the same months.
- **Thresholds:** a single factor k for gusts and one for waves, from 1.00 down to 0.60 in 0.01 steps, the highest that
  catches at least 75% of the tuning period's very rough events of that kind at lead 1 ("Don't go out": gusts 60k, waves
  2.5k), and at least 80% of rough events ("Take care": gusts 50k, waves 1.5k).
- **Spell rule:** for a day L days ahead, "Don't go out" is also given when *today's* corrected gust (or, in the full-card
  test, wave) is at "Don't go out" level **and** the corrected forecast for that day is at least at "Take care" level
  (the sea is very rough now and not clearly easing). "Today" is the day the forecast is made: day minus L.

## Test 1: clean test, 2025 southwest monsoon (gust warnings)
- Tuning: 19 Jan 2024 – 31 May 2025 (contains the 2024 southwest monsoon). Test: **1 Jun – 30 Sep 2025**, once.
- Events: point-days with ERA5 gust ≥ 60 km/h ("very rough by wind"); warning: corrected gust ≥ 60·k or the spell rule
  (gusts only). Lead 1 and lead 2.
- **Passes** if, at both leads: hit rate ≥ 70%, the lower end of its 95% interval (2,000 bootstrap resamples of whole
  days) ≥ 55%, and false-alarm share ≤ 60%. Also reported: the unchanged card's gust warnings (≥ 60 km/h raw) and
  "like yesterday" (ERA5's own gust the day the forecast is made).

## Test 2: full card, Jun – Dec 2026 (already seen; reported as such)
- Tuning for gusts: 19 Jan 2024 – 31 May 2026 (two southwest monsoons); waves as above. Test: **1 Jun – 15 Dec 2026**, once.
- Exactly version 1's tests and pass marks: wave height vs "like yesterday" (reported); rough-sea warnings (hit rate
  ≥ 70% at both leads, CSI not clearly worse than "like yesterday": upper end of the difference's interval above 0);
  **"Don't go out"**: hit rate ≥ 70% at both leads, lower 95% end ≥ 55%, false-alarm share ≤ 60%.

## What happens to the card
- **Test 1 passes and Test 2's rough-sea and "Don't go out" tests pass:** the card switches to version 2 (corrected
  waves and gusts, new thresholds, spell rule), showing both results. The line "a day without a warning is not a safe
  day" stays.
- **Otherwise:** the card stays as it is (honest wording, no green "Fine"), results are shown, and the next step is
  measured coastal winds.
- Results are published whichever way they go.

## Limits
ERA5 gusts are a model estimate, not measured wind; a fix tuned to ERA5 learns ERA5's view. The "today" values are the
model's own view of today, not measurements. Test 2 is not clean (see the honesty note). The Department of Meteorology's
sea area forecasts and warnings remain the official ones.
