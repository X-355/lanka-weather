# A rain forecast for every village: rules

**Status: APPROVED by the site owner on 29 Dec 2026 at 19:44 Sri Lanka time**, before anything was saved or scored.
Nothing in these rules changes from now on; a changed rule means a new, separately labelled test.

## Why
The Weather tab covers 18,592 towns and villages, but our own rain forecast is made for 191 points (25 district points and
166 towns). Every other village is shown the nearest forecast town within 8 km, or, further away, its district's number.
**Question: is a forecast made for the village's own square better than that?**

## What is made
- **Squares:** 0.1° (about 11 km), the same squares NASA's satellite rain comes in. 604 of them hold a village on our list.
  138 already have a forecast point inside and keep using it. **466 are new; they hold 10,401 villages.** In 374 of the 466,
  no forecast point is within 8 km of the villages' middle point.
- **Point:** the average position of the listed villages in the square. **District:** the one most of them belong to.
- **Method:** exactly the one already used for the 166 towns (`predict_places`): the same rain models, the same correction
  with five professional forecasts, the same amounts. **Nothing is trained, tuned or refitted for this.**
- Villages in the same square share one forecast. Our weather inputs aren't much finer than this, so nobody is told their
  village has a number of its own.

## Safety
- A separate job, started only after the evening forecast is saved. It never touches the ledger, the 25 districts, the 166
  towns, the headline scores or any other record. If it fails, the site shows what it shows today.
- One set a day, saved between 18:00 and 22:00, committed before the day starts, never replaced. An evening without one is
  **missing, not a miss.**

## On the site
From the first good evening, villages in the new squares show their square's forecast, marked **"new, test running"**. The
label stays until the verdict.

## The test
- **Days:** every saved target day from the first save to 31 March 2027. At least 60 days with NASA data; if fewer, it runs
  on until there are 60.
- **Compared, on the same squares and days:** (A) the square's own forecast; (B) what the site would show without it: the
  nearest forecast town within 8 km of the square's point, otherwise the district.
- **Referee:** NASA IMERG Early at that same square (`data/raw/imerg_grid`). None of our rain models learned from it. Its day
  runs 05:30 to 05:30 Sri Lanka time, not midnight to midnight: this is the same for A and B.
- **Main number:** the Brier score for 1 mm or more plus the Brier score for 10 mm or more, averaged over the 466 squares.
  Improvement = 1 − A/B. 95% range: 2,000 resamples of whole days, seed 20261229.
- Scored **once**, on 10 April 2027 or when the 60 days are reached. Nobody compares A and B before that.

## The verdict
- **Range all above 0:** it passes; the "test running" label goes.
- **Range includes 0:** not proven. It may stay, and the page says it has not been shown to beat the nearest town.
- **Range all below 0:** it is worse; it comes off and the site goes back to B.

The result is published whichever way it goes. Reported but deciding nothing: 1 mm and 10 mm separately, 25 mm, ranking (AUC),
the 374 far squares alone, hill and coast squares, how often A and B differ by 10 points or more, and missing evenings.

## Known weak points, written down in advance
- In very wet weeks both say "almost certain" for 1 mm, so A and B hardly differ; that is why 10 mm counts too.
- The satellite misses light rain and smooths showers, and it can be wrong over the hills.
- January to March is one season. A pass says nothing yet about the southwest monsoon.
- 50 mm or more stays research only, for villages too.
