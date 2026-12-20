# Hand checks of the situation-report reader (rules: "more than 10% wrong in DS or date -> fix and re-check")

Done by Claude against the report text, 21 Dec 2026, 03:55-04:40 Sri Lanka time. Samples and rows in the CSV files here.

| Check | Reader | Sample | Right | Clearly wrong | Unclear | Verdict |
|---|---|---|---|---|---|---|
| 1 | v1 (first pass) | 64 rows looked at (seed 20261221) | ~50 | 5 | ~9 | fails |
| 2 | v2 (nearest label within district block) | 100 (seed 20261222) | 82 | 6 | 12 | fails (6-18%) |
| 3 | v2.1 (same-row labels win, risk words, merged cells, date within 2 lines) | first 74 of 100 (seed 20261223) | 62 | 8 | 4 | fails (>10%) |

Where the mistakes are: almost all are the **wrong DS within the right district** on rows whose DS name is printed on a
different line (the tables centre each DS name on its block, and blocks are not always centred the same way). Dates
are rarely wrong. Rows whose **DS name is printed on the same row** as the incident were right in 48 of 49 cases in
check 3 (one unclear date).

Proposed next step (needs the owner's approval as an amendment, before any result): count as incidents only rows with
the DS named on the same row; mark DS-days that might hold an unconfirmed incident as unknown and leave them out.

## Check 4 (after Amendment 1): 100 random same-row incidents, seed 20261224 - PASSES
Reader v2.2 (same-row incidents only). Right: 98. Clearly wrong: 1 (#87, "Landslide Riak" is a typo of "Landslide Risk",
a warning row, not an incident; "riak"/"rsik" added to the risk words after this check). Unclear: 1 (#71, date taken
from a nearby line). Wrong rate 1-2%, under the 10% mark. The model work may go ahead (rules, "Before anything is
fitted").
