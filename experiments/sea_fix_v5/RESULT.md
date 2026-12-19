# Sea card fix, version 5: result

**Verdict: not enough measured data.** Nothing else is concluded (RULES.md: "If fewer than 4 points qualify, M1 and M2
are reported as 'not enough measured data' and nothing else is concluded"). The card stays as it is.

Run on 19 Dec 2026 at about 23:15 Sri Lanka time, after the rules were saved at 23:06 (commit 86814e3).
Output: `reports/experiments/sea_fix_v5.json`. Data: `data/stations_daily.csv.gz` (10,903 station-days).

## What the free measured data covers
Rule: a coast point needs a station within 30 km with a wind value on at least 70% of the tuning days.

| Coast point | Station | Distance | Tuning coverage | Test A days (of 122) | Test B days (of 123) |
|---|---|---|---|---|---|
| Negombo | Katunayake airport (VCBI, METAR) | 16 km | 100% | 122 | 123 |
| Hambantota | Mattala airport (VCRI, METAR) | 26 km | 99% | 122 | 123 |
| Colombo | Colombo Ratmalana (GSOD 43467) | 19 km | 72% | 85 | **0** |
| the other 11 | none qualifying | | | | |

Why the other points fail:
- **NOAA's copies of Sri Lankan synoptic station data (GSOD) stop in August 2025** (last values 16–24 Aug 2025 at every
  coastal station). Test B (Oct 2025 – Jan 2026) has no synoptic data at all.
- Before that, most coastal synoptic stations have a daily wind value on only about half the days: Galle 47%,
  Batticaloa 47%, China Bay (Trincomalee) 47%, Pottuvil 49%, Jaffna 50%, Mannar 55%, Colombo 57%, Puttalam 46%
  (and Puttalam and Jaffna are just over 30 km from their points). Hambantota (98%) qualifies but Mattala airport is
  preferred under the rules.
- The archive has **no** airport reports for Trincomalee (VCCT) or Batticaloa (VCCB), and almost none for Jaffna (VCCJ).
- MJO: the Bureau of Meteorology's server refused GitHub's machines (HTTP 403). The site owner offered to download the
  file by hand, but it was not needed: the test stopped at the station check, before the MJO is used.

Only station coverage was looked at, never whether any warning was right or wrong. M1 and M2 were not scored.

## What this means
Free public measured wind for Sri Lanka's coast is too patchy to judge a sea warning: after August 2025 there are two
airports. The test can only be done with the **Department of Meteorology's own coastal station records** (their site
offers historical data on request) or with **reports from the boats** (the site owner's Negombo trawler friends).
Both are on the after-Christmas list. A version 6 would keep these rules and pass marks and only add the new data.
