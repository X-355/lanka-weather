# Cricket tab spot check: Sri Lanka v Australia women's ODIs, Rangiri Dambulla, 15, 18 and 20 Dec 2026

Written 13 Dec 2026, before any of the three matches. Nothing below changes afterwards.

**This is a spot check, not a test.** Three days at one ground can't show whether the chances are well calibrated;
it can only show whether the tab was obviously right or wrong on days people cared about. The real test comes later
(many grounds and days, scored against NASA satellite rain, rules fixed first).

## What is saved, before each match
The Cricket tab's "Day game" number for Dambulla (playing hours 10:00–17:30 Sri Lanka time, matches start 10:00):
the share of ECMWF's 51 ensemble runs with ≥ 1 mm and with ≥ 10 mm in those hours, and the mean amount.
Saved in `forecasts.jsonl`: once now (2–7 days ahead) and once the evening before each match (about 15 h ahead).

## What counts as the outcome
From match reports (ESPNcricinfo / cricket.com.au / Sri Lanka Cricket): did rain interrupt play (any delayed start,
stoppage, or overs lost to rain)? Yes or no. NASA IMERG daily rain at Dambulla is noted alongside.

## How it is judged
For each match, using the evening-before forecast: "right" if the chance of ≥ 1 mm was 50% or more and rain
interrupted play, or under 50% and it didn't; otherwise "wrong". Also the Brier score over the three matches
(lower is better). Reported as it comes, with the caveat above.
