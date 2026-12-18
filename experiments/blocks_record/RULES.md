# Live record: rain by time of day and rain during play (rules fixed in advance)

Written 18 Dec 2026, about 10:05 Sri Lanka time, before any forecast was saved. Nothing below changes after.

## What is tested
Two cards show the same kind of number, the share of ECMWF's 51 ensemble runs with **at least 1 mm** of rain in a time
window, at a place:
1. **Weather tab, "Rain and lightning by time of day":** four blocks, Sri Lanka time: morning 06–12, afternoon 12–18,
   evening 18–24, overnight 00–06 (of the next calendar day).
2. **Cricket tab, "Chance of rain during play":** a day game, 10:00–17:30.
Lightning is not tested here (there is no free lightning record over Sri Lanka).

## What is saved, and when
Every evening, in the same job that issues the daily forecast (started by the user's server at about 18:05 and 18:35;
only the first save of a date is kept), `lankaweather/blocks_record.py` saves for **tomorrow**:
- at each of the site's **25 district points**: the four blocks' chance (share of the 51 runs with ≥ 1 mm) and the
  runs' mean amount;
- at each of the **6 international grounds** on the cricket tab: the same for the day-game window.
Hours follow the cards exactly: rain is stamped at the end of its hour, so a window a–b takes the hours ending after a
and up to the one that covers b. Saved to `data/blocks_record/forecasts.jsonl` with the run time. Nothing is saved
outside 18:00–22:00 Sri Lanka time (a late timer cannot take a date's place).

## Truth
NASA GPM IMERG **half-hourly** rain (Late run; Final where available), mean of the 3×3 cells (0.1°, about 30 km box)
around each point, as in `lankaweather/imerg.py`; a window's total is the sum of its half-hours (rate × 0.5 h). An
event is **≥ 1 mm** in the window. Windows with any missing half-hour are left out.

## First verdict
On or after **1 March 2027**, once at least **60** target days are saved and have IMERG truth, scored once. Later
updates are reported but the first verdict stands as the test.

## Pass marks (each card on its own)
- **Brier skill score against climatology above 0**, with the lower end of its 95% interval (2,000 bootstrap resamples
  of whole days) above 0. Climatology: for each place and window, the share of saved days with an event (the rival
  is told the true frequency; a strict rival).
- Reported alongside: reliability (in 10-percentage-point bins of the forecast chance, how often it rained), the
  hit rate and false-alarm share at 50%, and the same scores by season.

## What happens to the cards
- Passes: the card's tag changes to "tested ✓" with the result on the card.
- Fails: the tag says it did not pass, with the result. Results are published whichever way they go.

## Limits
IMERG is a satellite estimate: it misses some light showers and is a ~30 km average, while the forecast is for a
point. The record starts in the northeast monsoon; a full year is needed to cover all seasons.
