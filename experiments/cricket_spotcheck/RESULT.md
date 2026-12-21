# Cricket tab spot check: result

Sri Lanka v Australia women's ODIs, Rangiri Dambulla, 15, 18 and 20 Dec 2026. Judged on 21 Dec 2026 exactly as
`RULES.md` (fixed 13 Dec) says; the rules were not changed.

**This is a spot check, not a test.** Three matches at one ground can't show whether the chances are well calibrated.

## Which saved forecast was used

Rule: the evening-before save (first row in `forecasts.jsonl` whose `kind` starts with "evening-before" for that match).
No row saved after a match's 10:00 Sri Lanka start (04:30 UTC) was used.

| Match | Row used (saved_at, UTC) | kind | Lead | Why |
|---|---|---|---|---|
| 1st ODI, 15 Dec | 2026-12-13T10:51:19Z | test run 13 Dec (2nd save) | ~2 days ahead | **No evening-before row exists.** GitHub's scheduled timer ran the 14 Dec evening save 21 h late (run 49531677985, 15 Dec 11:41 UTC), after the match had started, so that row is unusable. Fallback: the latest row saved before the start. This row also uses the original 09:00–17:00 rain window (see the amendment in RULES.md), not the corrected 10:00–18:00 one. |
| 2nd ODI, 18 Dec | 2026-12-17T14:13:12Z | evening-before 2nd ODI | ~14 h | First evening-before row for this match (a second one at 17:53 UTC was ignored). |
| 3rd ODI, 20 Dec | 2026-12-19T14:13:14Z | evening-before 3rd ODI | ~14 h | First evening-before row for this match (a second one at 16:57 UTC was ignored). |

Runs checked with `gh run list -R X-355/lanka-weather -w cricket_spotcheck.yml`.

## Outcomes (from match reports; details and URLs in `outcomes.jsonl`)

All three were day games scheduled to start at 10:00 local.

- **1st ODI:** yes, rain interrupted. Wet outfield delayed the start by 1 h 15 min and cut the game to 45 overs a side.
  Note: the delay came from a rain-soaked outfield rather than rain falling during play (probably rain before 10:00,
  outside the forecast window). It is counted as "yes" because the rule counts any delayed start or overs lost to rain.
- **2nd ODI:** yes. Several rain stoppages, overs cut, then washed out (no result, 33 overs possible).
- **3rd ODI:** no. Full 50 overs each side, no rain delay.

## Judgement

| Match | Chance of ≥ 1 mm (p1) | Rain interrupted? | Verdict | Brier term |
|---|---|---|---|---|
| 1st ODI | 1.00 (2 days ahead) | Yes | Right | 0.000 |
| 2nd ODI | 1.00 | Yes | Right | 0.000 |
| 3rd ODI | 0.882 | No | **Wrong** | 0.778 |

**2 of 3 right. Brier score over the three matches: 0.259** (lower is better; always saying 50% would score 0.25).

Caveats:
- Three matches at one ground: a spot check, not a test.
- The 1st ODI used a 2-days-ahead forecast (and the older rain window) because GitHub ran the evening save late.
- "≥ 1 mm somewhere in 10:00–18:00" is not the same as "rain stops play": on the 3rd ODI the ensemble's mean was only
  3.0 mm with 0% chance of ≥ 10 mm, i.e. it expected light showers, and play wasn't interrupted. The tab's p1 ran
  high (0.86–1.0) in every save for all three days, so it couldn't tell the dry day from the wet ones here.
