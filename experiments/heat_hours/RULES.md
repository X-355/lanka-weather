# Heat by the hour: can we say which hours of tomorrow will be too hot for school sport? (rules fixed in advance)

**Approved by the site owner on 28 Dec 2026, 19:26 Sri Lanka time, before any data was downloaded or any forecast was
compared with anything.** The saved time is this file's commit time. Nothing below changes after.

## The question
A district-wide "it will be hot" does not help a teacher or a coach. The site owner set the two times that matter:
- **School time, P.E. periods: 07:30 to 13:30**
- **Practice: 14:00 to 18:00**

The evening before, can we say for each hour of these two times how hot it will feel and how clean the air will be, and
which hours are better?

## The colours
Heat index: the temperature the body feels from heat and humidity, in the shade, rounded to whole degrees Celsius.
The site owner lives here and finds the Department of Meteorology's levels too high for children playing sport, so the
colours use the stricter American bands (US National Weather Service). Plain words, so they are not mixed up with the
Department's own words:
- **Green, below 32:** normal care, drink water.
- **Orange, 32 to 38:** hot; short sessions, shade and water breaks.
- **Red, 39 and above:** too hot for hard sport.

39 is also where the Department's "Caution" starts (39 to 45 Caution, 46 to 52 Extreme caution, above 52 Danger, as its
Additional Director General was reported on 28 March 2026). The Department's advisory is always shown first, word for
word, with its own levels.

**Heat and air together (the site owner's idea, 28 Dec 2026).** Air quality uses the US index (AQI), hour by hour:
- AQI 100 or below: the heat colour stands.
- AQI 101 to 150 (unhealthy for sensitive groups): one step up. Green becomes orange, **orange becomes red**.
- AQI above 150 (unhealthy): red, whatever the heat.

The card always says which one caused it: heat, air, or both. Studies find heat and fine-particle pollution together do
more harm than the two added up (for example USC, 2022, 1.5 million deaths in California), but no health body we found
publishes a combined scale for sport. **This one-step rule is our own, and the card says so.**

Heat index formula: the US National Weather Service's (Rothfusz, with its published adjustments), from air temperature
and dew point.

## Already seen (disclosed)
No forecast has been compared with any measured heat. What is known: the Weather tab already shows a "feels like" label,
never tested, on American levels (Caution from 27, Extreme caution from 32, Danger from 41); and the sea test
(`experiments/sea_fix_v5`) found the airport reports patchy for wind.

## Data
- **Truth: measured temperature and dew point** in the hourly airport reports (METAR), from the Iowa Environmental
  Mesonet archive: Katunayake, Ratmalana, Mattala, Jaffna, Trincomalee, Batticaloa. Measurements, not a model.
- **Forecast:** hourly temperature and dew point from ECMWF IFS, NOAA GFS and DWD ICON, archived about a day ahead
  (Open-Meteo Previous Runs, `previous_day1`). These runs are a little older than what the site would have at 18:00 the
  evening before, so the test is slightly harder than real use.
- **Air, truth:** measured hourly PM2.5 or AQI from the Central Environmental Authority's network (aq.cea.lk), only if
  its terms or its permission allow it. **Air, forecast:** Copernicus CAMS through Open-Meteo.
- **Hours used:** whole UTC hours, which are the half hours in Sri Lanka. School time: 07:30, 08:30 ... 13:30 (7 values,
  at least 6 measured or the day is left out). Practice: 14:30, 15:30, 16:30, 17:30 (4 values, at least 3 measured).
- A station needs at least 150 usable days in the test year. **Fewer than 3 such stations: "not enough measured data",
  the test stops there and the card is not built on it.**

## Periods
- **Tuning (heat):** from the first day all three forecasts are archived (2024) to 31 Dec 2025.
- **Test, never used for anything before:** 1 Jan to 27 Dec 2026, including the whole hot season (March to May).

## The forecast being tested
1. The average of the three models' temperature and dew point, hour by hour, then the heat index.
2. One correction for each hour of the day, the average error over the tuning days **at the other stations only**. The
   station being tested never corrects itself, because most of the 25 districts have no station and that is what we
   need to know.
3. A time (school or practice) is called red when its hottest forecast hour reaches a trigger. The trigger is the
   highest whole degree that catches at least 85% of the red days in the tuning period, one for each of the two times.

## Pass marks
Judged separately for school time and practice. All four are needed for the heat part:
1. **Catches the hot ones:** at least 80% of the station-days that measured 39 or more, with the lower end of the 95%
   range at 70% or more.
2. **Doesn't cry wolf:** at most 40% of its red calls are false alarms.
3. **Better than yesterday:** the hourly heat index error is smaller than simply repeating yesterday's measured value for
   the same hour, with the whole 95% range on the right side, and no more than 2.0 degrees on average.
4. **Right colour:** the heat colour of the hour is right at least 70% of the time, and better than always giving that
   station's most common colour for that hour in the tuning period.

**The air part is judged alone.** Pass: at least 70% of measured hours above AQI 100 are caught, at most 50% of its calls
are false alarms, with at least 30 bad-air station-days. Past CAMS forecasts may not be kept as they were issued. If they
are not, the past decides nothing and the air part waits for a live record, saved every evening. **Air counts
in the colours from the first day the card is live**, because the two belong together and this errs on the careful side.
Until the air part has a verdict the card's tag says "Heat: tested. Air: our own rule, test running". If the air part
fails, the card says so and air stops changing the colours.

Ranges: 2,000 bootstrap resamples of whole days, seed 20261228. Fewer than 30 measured red station-days in a time:
"too few hot days", no verdict for that time.

## Also reported (deciding nothing)
Each station alone; March to May alone; how often the hottest and coolest hour were right to within an hour; the raw
forecast without the correction; every day that measured "Extreme caution" or more, with what we would have said.

## What happens after
Results are published here whichever way they go, and shown to the site owner before any change to the site.
- **Pass:** a card for all 25 districts, the Department's own warm weather advisory first and word for word, then the two
  times with their hours. A live record starts, saved every evening before the day. The same hours are shown on the
  Cricket Weather tab for the school, club or ground a visitor picks, from the forecast for its town. Forecast squares are
  9 to 25 km wide, so schools in one town share the same hours, and the tab says so.
- **Fail:** no colours from us. Only the Department's advisory is shown.
- **One time passes, the other fails:** only the one that passed gets calls.

## Limits, and what the card must say
- The heat index is for the **shade**. In direct sun it can feel several degrees hotter, and running makes it worse. So a
  green hour is written "normal care", **never "safe"**.
- The stations are airports, mostly near the coast. The hills and most inland towns are untested, and the card must
  say so for those districts.
- Children, and anyone not used to the heat, can get ill below these levels. This is weather information, not medical
  advice. Schools follow the Ministry of Education and the Ministry of Health.
