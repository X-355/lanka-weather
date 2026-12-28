# Heat by the hour: result

Run 28 Dec 2026, about 20:25 Sri Lanka time, once, on the rules fixed that evening (`RULES.md`). Every number is in
`result.json`. A second, separately written count gave the same days, hits and false alarms.

## Verdict: did not pass, for school time or for practice

| Test year 2026 | School time, 07:30-13:30 | Practice, 14:00-18:00 | Needed |
|---|---|---|---|
| Station-days tested | 1,096 | 986 | |
| Days that measured 39 or more | 587 | 418 | 30 or more |
| Caught | **97%** (95-99%) | **94%** (91-96%) | 80%, lower end 70% |
| Red calls that were false alarms | **36%** | 48% (fails) | 40% or less |
| Average error by the hour | 2.05 degrees (fails) | 2.43 degrees (fails) | 2.0 or less |
| The same, just repeating yesterday | 2.09 degrees | 2.16 degrees | must be clearly beaten (fails both) |
| Right colour for the hour | **71%** (usual colour: 57%) | 64% (usual: 65%, fails) | 70%, and better than usual |

School time met three of the four marks and missed the fourth: its error was 0.05 over the limit and not clearly better
than repeating yesterday. The rules need all four, so it did not pass. Practice failed three of the four.

By the rules, **the site gets no heat colours from us.** Only the Department of Meteorology's advisory may be shown.

## What was measured
Trincomalee and Batticaloa had no usable reports. Katunayake, Ratmalana, Mattala and Jaffna did; Jaffna has too few in
the afternoon, so practice was judged on three stations. All four are near sea level. Nothing here says anything about
the hills or the east coast.

## Why it failed
The weather models are too cool and too dry at these airports, by a different amount at each. Before correction their
heat index was about 2 to 4 degrees too low. One island-wide correction fixes the average but not each place: after it,
Mattala still read about 2 degrees too high and Ratmalana up to 2 degrees too low.

## Worth knowing (decides nothing)
**The uncorrected forecast hides most of the hot days.** On school days that measured 39 or more, the plain average of the
three models reached 39 on 54 of 587 (9%). In practice hours, 5 of 418 (1%). Any "feels like" number taken straight from
these models should be read as too low at these places. Airport thermometers have their own errors, and the reports are in
whole degrees, so the size of the gap is approximate.

At these stations 39 or more was measured on 54% of the school days tested and 42% of the practice days.

## Next
These months have now been seen, so a changed method cannot be proved on them. A new version would need its own rules
and a clean live record.
