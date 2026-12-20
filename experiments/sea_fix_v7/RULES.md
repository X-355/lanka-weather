# Sea card fix, version 7: separate models for the east/north and the west/south coasts (rules fixed in advance)

Written 19 Dec 2026, before version 7 was run on anything (the saved time is this file's commit time). Nothing below
changes after. The site owner asked for it on 19 Dec 2026 ("can't we run it now").

## Why
Version 6 (`experiments/sea_fix_v6/RESULT.md`) caught over 90% of very windy days on the west coast but only a third on
the east and north coasts: one pooled model learned mostly the west coast's monsoon gales. The east and north get their
windy days from different weather (northeast monsoon surges, Bay of Bengal systems). Version 7 fits them separately.

## Honesty: two parts
Versions 2–6 were all tested on the same two periods and their results, coast by coast, have been seen. Designing
version 7 from those results and testing it on the same months again could pass by luck. So:
1. **Part 1, already seen (decides nothing):** version 7 on version 6's Test A and Test B, reported as already seen.
2. **Part 2, the clean test: a live record.** Version 7 is fitted on all data up to 15 Dec 2026, **frozen tonight**
   (every number saved in `data/sea_record/model_v7.json`, committed tonight right after these rules), and its warnings are saved every
   evening, before the days they are for. Only Part 2 can change the card.

## The model (both parts)
Exactly version 6's model (`experiments/sea_fix_v6/RULES.md`: logistic regression, C = 1.0, standardised inputs:
quantile-mapped day-ahead gust, quantile-mapped gust for today, MJO PC1 and PC2 for the day before the forecast is
made, one indicator per point; "Don't go out" at the highest chance in 0.01 steps catching at least 75% of the tuning
events at lead 1, used at lead 2), except that it is fitted **separately for two coast groups**, each season and lead:
- **East/north:** Arugam Bay, Batticaloa, Trincomalee, Mullaitivu, Point Pedro.
- **West/south:** Kalpitiya, Chilaw, Negombo, Colombo, Beruwala, Galle, Matara, Hambantota, Mannar.
Each group gets its own threshold. Events: ERA5 gust ≥ 60 km/h. Seasons: southwest May–Sep, northeast Oct–Apr.

## Part 1 (already seen)
Test A: 1 Jun – 30 Sep 2025 (tuning 19 Jan 2024 – 31 May 2025, southwest days). Test B: 1 Oct 2025 – 31 Jan 2026
(tuning 19 Jan 2024 – 30 Sep 2025, northeast days). Same pass marks as versions 1–6, reported with version 6 and
version 2 alongside, and by coast group. Labelled "already seen"; it decides nothing.

## Part 2 (clean): the live record
- **Frozen model:** fitted on 19 Jan 2024 – 15 Dec 2026 (all data in `experiments/sea_fix_v2/data/v2_daily.csv.gz`),
  per group, season and lead, with its quantile maps; saved in `data/sea_record/model_v7.json` tonight and never refitted.
- **Saving:** every evening between 18:00 and 22:00 Sri Lanka time (the forecast's issuing window), from the evening of
  **20 Dec 2026**, a step in the daily forecast run saves, for each of the 14 points, the chance and the "Don't go out"
  decision for tomorrow (lead 1) and the day after (lead 2), to `data/sea_record/forecasts.jsonl`, one line per evening.
  Inputs, all live at saving time: Open-Meteo's default-model daily maximum gust for today, tomorrow and the day after
  (the same source as the archived forecasts the model was fitted on), and NOAA's real-time MJO index (ROMI) for the day
  before (if that day is not yet published, the latest value up to 3 days older; if none, nothing is saved that evening).
  Saves outside 18:00–22:00 are not made. An evening with no save is missing, not a miss.
- **Truth:** ERA5 daily maximum gust at the 14 points (Open-Meteo archive, as in versions 2–6), fetched when published.
- **First verdict: on or after 15 Oct 2027**, on target days 21 Dec 2026 – 30 Sep 2027, separately for the northeast
  season (21 Dec 2026 – 30 Apr 2027) and the southwest season (1 May – 30 Sep 2027).
- **Pass:** in **both** seasons, at **both** leads: hit rate ≥ 70%, the lower end of its 95% interval (2,000 bootstrap
  resamples of whole days, seed 20261219) ≥ 55%, false-alarm share ≤ 60%. A season with fewer than **30** very windy
  point-days gets "too few events" and no verdict, and the record continues to the next full year.

## Amendment, 20 Dec 2026 about 21:15 Sri Lanka time (before any evening was saved)
On the first evening (20 Dec) nothing was saved: NOAA had not published the MJO index (ROMI) after 15 Dec, so the
newest value was 5 days old, over the 4-day limit above. The dry run of 19 Dec had already used a value 4 days old; the
limit was set without first checking how late NOAA publishes, which was our mistake. To keep the record without gaps,
from 20 Dec: the newest published ROMI value **up to 14 days old** is used; if none is that recent (or NOAA cannot be
reached), the MJO is set to its long-term mean **(0, 0)** and the save is flagged. Each save records the MJO date, its
age in days and its source. Nothing else changes: model, coefficients, thresholds, truth, periods, events and pass marks
are as above. No forecast had been saved and no truth for the live period had been seen when this was written. The
verdict uses every save; alongside it, the results are also reported separately for saves whose MJO was at most 4 days
old, so the effect of this change is visible.
The MJO changes slowly (it moves around the globe over 30–60 days), so a value a week or two old still carries most of
its information; the neutral value simply means the model runs on the gusts alone that evening.

## What happens to the card
Part 1 changes nothing. If Part 2 passes, version 7 is proposed for the card as the Strong wind watch, with its record
shown; if it fails, the card stays as it is and the record is published. The Department of Meteorology's warnings,
shown first on the sea card, remain the official ones.

## Limits
ERA5 gusts are a model estimate, not measured wind. The east/north group has few very windy days, so its numbers are
uncertain. A live Open-Meteo forecast may differ slightly from the archived ones the model was fitted on.
