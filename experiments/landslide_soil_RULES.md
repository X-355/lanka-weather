# Soil moisture + multi-day rain landslide test: rules fixed in advance

Written and committed before the soil-moisture data or any result was looked at. The only thing known when these rules were
written: which data sources exist and roughly how many landslide records each has per year (from the probe run).
Nothing below may be changed after the test has run; a changed rule means a new, separately labelled test.

## Question

In Sri Lanka's 13 landslide-prone districts, does knowing how wet the ground already is (soil moisture at three depths
down to 1 m) help pick out the days on which landslides were actually recorded, beyond what the rain alone (that day,
the last three days and the month before) already tells us?

## Data

- **Landslide records (the truth).** DesInventar Sri Lanka, the Disaster Management Centre's disaster records
  (desinventar.net export): event types LANDSLIDE, CUTTING FAILURE, ROCK FALL and EARTH SLIP, with a full date and a
  district. NASA Global Landslide Catalog (COOLR reports layer, Sri Lanka): every report except those with trigger
  "construction", placed in a district by its coordinates (DesInventar's own district boundaries).
- **Rain.** ERA5 daily rain at each district's point (the site's existing history, data/raw/era5).
- **Soil moisture.** ERA5 volumetric soil water at 0–7, 7–28 and 28–100 cm (Open-Meteo archive, model era5), the value
  at 00:00 Sri Lanka time of the day, i.e. how wet the ground was before that day's rain.

## Unit and label

One row per district and day, for the 13 districts in `lankaweather.landslide.PRONE`, from 2001-01-01 to the last day
on which either source has any Sri Lankan record (later days are left out: no record there means no data, not no
landslide). Label = 1 if at least one record falls in that district on that day, else 0.

## Two models (logistic regression, L2, C = 1, inputs standardised on the training days)

- **A, rain only:** log(1 + rain that day), log(1 + rain over that day and the two before), log(1 + rain over the 28
  days before those three), plus one indicator per district (record-keeping differs by district).
- **B, soil + rain:** everything in A, plus the three soil-moisture layers, each as a z-score against that district's
  own training days, plus log(1 + rain that day) × each soil z-score (wet ground and heavy rain together).

## Split

Event days (district-days with label 1) are sorted by date. The cutoff is the date of the event day two-thirds of the
way through that list. Training = all district-days before the cutoff; test = the cutoff and after. Both models are
fitted on the training days only.

## Scores on the test days

- AUC of B, and the difference AUC(B) − AUC(A). 95% ranges from 2000 bootstrap resamples of whole dates (seed 0).
- Brier skill of B against A: 1 − Brier(B) / Brier(A).
- For reference only (not part of the pass mark): NBRO's 24-hour rule applied to ERA5 rain (≥ 75 mm that day):
  share of event days it flags and share of its flagged days with a record. Also, for reference: the same scores with
  the label moved one day later (records are sometimes dated the day they were reported), and for each source alone.

## Pass mark (all four)

1. At least 20 event days in the test.
2. AUC(B) 95% range above 0.5.
3. AUC(B) − AUC(A) 95% range above 0 (soil moisture adds something rain alone does not).
4. Brier skill of B against A above 0.

## What the site does with the result

- **Pass:** the Landslide watch shows model B as a forecast: for each district, the chance of a recorded landslide on the
  forecast day next to that district's normal, using the forecast rain and forecast soil moisture (ECMWF IFS through
  Open-Meteo). The page says it was trained on ERA5 and records, and what its test scores were.
- **Fail:** no chance is shown. The page shows, clearly labelled as information and not a tested forecast, how wet the
  ground is at each depth (compared with the district's own record since 2000 for the same month) and the multi-day rain
  totals, with the test result linked. The test re-runs when new records are added to the sources.

## Known limits, stated now

Records are incomplete (small slides in remote places go unreported, reporting improved after 2006), dates can be the
report date rather than the slide date, and one point per district stands for a whole district. ERA5 soil moisture is a
model estimate on a ~25 km grid, not a measurement. These limits make a pass harder, not easier.
