# Does dew help the chasing side in Sri Lanka? Does winning the toss help? (rules fixed in advance)

Written 14 Dec 2026, before any match records or weather for this test were downloaded. Nothing below changes after.

## Why
The Cricket Weather tab shows "heavy dew" / "some dew" for evening games, with the usual belief that dew wets the
ball and helps the side batting second. That belief is a rule of thumb, marked Untested. This test asks whether it
shows up in real results at Sri Lankan grounds.

## Data
- **Matches:** Cricsheet ball-by-ball records (cricsheet.org, ODC-BY), match info only (date, city/venue, toss,
  batting order, result): men's and women's ODIs and T20 internationals, and the Lanka Premier League, every match
  played in Sri Lanka. Tests and other multi-day matches are left out (dew matters only for evening play).
- **Weather:** ERA5 hourly reanalysis from Open-Meteo's archive at each venue's city (temperature, dew point, wind
  at 10 m), Sri Lanka time. ERA5 is a ~25 km grid, so this is the town's air, not the outfield.
- **Evening dew** on a match day: the air between 19:00 and 22:00 came within **2.0 °C of its dew point** at some
  hour and the mean wind was **under 10 km/h** ("dew-prone evening"). Otherwise "no dew evening". This is the same
  kind of rule as the tab's (the tab uses 1.5 °C for "heavy"), fixed here before looking.
- Cricsheet has no start times, so day games and evening games can't be separated exactly. T20s in Sri Lanka are
  mostly evening games, so **T20s are the main test**; ODIs are reported separately and only as background.
- **Kept:** matches with a result (a win, including by DLS). **Left out:** no results, ties, abandoned matches.

## Tests (each on its own; nothing is re-cut afterwards)
1. **Dew (main test, T20s):** the share of matches won by the side batting second on dew-prone evenings, minus the
   same share on no-dew evenings. 95% interval from 10,000 bootstrap resamples of matches.
   - **supports the belief:** the interval is entirely above 0;
   - **no clear difference:** it includes 0;
   - **against the belief:** it is entirely below 0.
   - If either group has fewer than 30 matches: **not enough data**, nothing claimed.
2. **Dew (ODIs):** the same, reported but not used for the verdict.
3. **Toss:** the share of all kept matches (T20s and ODIs) won by the toss winner, with a 95% interval (Wilson).
   Above 50% with the interval above 50% = winning the toss helped; interval includes 50% = no clear effect.
4. **Descriptive:** the side batting second's win rate at each of the five international grounds.

## What this can and can't say
It looks at professional matches only. School and club games, other pitches and other times of day may differ. A
"no clear difference" means the effect, if any, is too small to see in these matches, not that dew does nothing.
Results are published as they come, including if they go against the belief.

## Result, 14 Dec 2026 (reports/experiments/cricket_dew.json)
555 matches with a result in Sri Lanka, May 2003 – Aug 2026 (305 T20s, 250 ODIs; men's and women's internationals
and the Lanka Premier League).
- **Dew, T20s (main test): no clear difference.** The side batting second won 48% on dew-prone evenings (106 matches)
  and 57% on other evenings (199). Difference −9 points, 95% interval −21 to +2: if anything the wrong way for the
  belief, but within chance.
- **Dew, ODIs (background):** 56% (86) vs 48% (164); difference +8, interval −5 to +21: no clear difference.
- **Toss: no clear effect.** Toss winners won 51.5% (95% 47.4–55.7%) of 555 matches.
- Chasing sides won 50–63% at each ground (Galle's 63% is only 19 matches).
