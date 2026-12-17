# Is "Where's good this week" any good? (rules fixed in advance)

Written 17 Dec 2026, before any truth data for this test was downloaded. Nothing below changes after.

## What the card does
For 16 places (Negombo … Yala, as in `site/assets/island.js`), each of the next 7 days is called **good** when the
forecast rain for the day is **under 5 mm** (beaches also need waves under 1.5 m; the waves are tested separately in
`experiments/sea_test/`). This test checks the rain part, which decides most days.

## Forecasts tested
The card's own source as it was issued: Open-Meteo's archived earlier runs (previous-runs API, default models,
hourly precipitation "previous_day1" … "previous_day7"), summed over each Sri Lanka day. Lead N = the run made about
N days before. Every day from 1 Jan 2024 (or the archive's first day, if later) to 10 Dec 2026 with forecast and truth.

## Truth
ERA5 daily rain at the same point (Open-Meteo archive), Sri Lanka days. A day is truly good if it had under 5 mm.
(ERA5 is a ~25 km model reconstruction made with observations; NASA IMERG satellite rain may be added later as a
second check, without changing this verdict.)

## Rival
**The calendar:** for each place and day of the year, the share of good days in ERA5 2001–2023 within ±7 days of
that date; it calls a day good if that share is 50% or more. The card must beat it.

## Tests
For leads **1–3 days** and **4–7 days** (pooled within each group):
- the share of days called right (good or not) by the card, minus the calendar's, 95% interval from 2,000
  bootstrap resamples of whole days. **Passes** if the interval is entirely above 0 in **both** groups.
- Also reported: of the days the card called good, the share that really were good; of the truly wet days, the share
  the card caught.
The card's "Untested" tag comes off only if both groups pass (and the beach-wave part is covered by the sea test).
Results are published whichever way they go.
