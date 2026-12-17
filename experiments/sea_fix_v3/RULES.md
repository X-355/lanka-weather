# Sea card fix, version 3: the Bay of Bengal (rules fixed in advance)

Written 18 Dec 2026, about 00:25 Sri Lanka time, before the forecast-pressure data (`fetch_pressure.py`) had arrived.
Nothing below changes after. Builds on version 2 (`experiments/sea_fix_v2/`), whose clean test caught 86% of very
windy days but with 63% false alarms (limit 60%).

## The idea (the site owner's)
Strong wind at sea depends on what the Bay of Bengal is doing, not only on the season: when pressure drops in the Bay,
the southwest monsoon pushes harder across Sri Lanka; in October–January, lows and cyclones in the Bay drive the east
and north coasts. Version 2 knew the season but not whether the monsoon was pushing hard.

**What was looked at before writing this (disclosed):** ERA5 daily pressure for 2024 only (Colombo, Trincomalee and
four Bay/sea points) against 2024 ERA5 coastal gusts. In June–September 2024 the Colombo-minus-central-Bay pressure
difference was typically 4.6 hPa on very windy days (west and south coasts), 2.7 hPa on rough-only days, about 0 on
calmer days (77 of 87 very windy days above the rough-only median). October–December 2024 had only 6 very windy days:
nothing could be said. No 2025 or 2026 pressure has been looked at.

## The pressure signal
**Bay gradient** = forecast mean sea-level pressure at Colombo (6.9 N, 79.8 E) minus that at the central Bay of
Bengal (15 N, 88 E), daily mean, from the same day-ahead forecasts as the gusts (Open-Meteo previous-runs archive,
default models; lead 1 and lead 2 as for the gust). Live, the site can get the same from Open-Meteo's forecast.

## Version 3
Exactly version 2's gust watch (per-point quantile maps of the gust forecast and of today's gust, tuned on
19 Jan 2024 – 31 May 2025; "Don't go out" threshold and spell rule as chosen there), plus, **in June–September only**,
a **Bay gate**: the watch is given only when the Bay gradient for that day is at least **g**.
- **g** is chosen on June–September 2024 (lead 1): the highest value, in 0.1 hPa steps from 6.0 down to −2.0, at which
  the gated watch still catches at least **75%** of that period's very windy point-days (ERA5 gust ≥ 60 km/h, all 14
  points) that the ungated watch caught. (So the gate may cost at most a quarter of the catches, to cut false alarms.)
- Outside June–September there is no gate (version 2 unchanged): October–January is reported on its own below.

## Test A (clean): 2025 southwest monsoon
1 Jun – 30 Sep 2025, run once, leads 1 and 2, all 14 points. Events: ERA5 gust ≥ 60 km/h.
**Passes** if at both leads: hit rate ≥ 70%, lower end of its 95% interval (2,000 bootstrap resamples of whole days)
≥ 55%, false-alarm share ≤ 60%. Reported alongside: version 2 (no gate), the card as now, "like yesterday".

## Test B: the Bay of Bengal storm season
1 Oct 2025 – 31 Jan 2026 (includes Cyclone Ditwah, late Nov 2025), run once, version 2/3 (identical here: no gate
outside June–September), leads 1 and 2. Same events and pass marks as Test A. Reported also for the east and north
coasts (Arugam Bay, Batticaloa, Trincomalee, Mullaitivu, Point Pedro) on their own.
Disclosure: version 1's tuning (15 Nov 2025 – 31 May 2026) used these months' ERA5 gusts in aggregate; nothing was
tuned on them here.

## What happens to the card
- **Test A passes:** the watch uses the Bay gate in June–September, and its note says it passed on the 2025 monsoon.
- **Test B passes:** the note says it passed in the storm season too. **Test B fails:** the watch stays experimental for
  October–May, with Test B's record shown, so people can see how it does in this season.
- Changes to the card are shown to the site owner before they go live. Results are published whichever way they go.

## Limits
ERA5 gusts are a model estimate, not measured wind. One pressure difference is a simple summary of the Bay; cyclones'
positions vary. The Department of Meteorology's sea area forecasts and warnings remain the official ones.
