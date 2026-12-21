# Landslide v2: data notes

**Personal data.** None is used. The truth table (`data/landslide_events/v2_district_truth.csv`) holds only date,
district and labels. DMC's reports name affected families' counts and sometimes safe locations (schools, temples);
none of that is read into any v2 file. No NBRI hazard map is used (that is v3).

**How the rules are applied where they leave room** (all decided before fitting, none after seeing a model or score):
- *Range = first to last date.* A row or summary row listing separate dates ("2026.05.22,27") is treated as the range
  from the first to the last (6 days here), not as two single days, so it is a window only if that span is 2–3 days.
- *Reader v2.2's "no_counts" rows* (a landslide-type word with no numbers after it) are not confirmed incidents, as in
  Part A: that district-day is unknown, not a landslide day.
- *Reader v2.2's DS ties* ("ds_tie", "unknown_ds") concern only the DS division, which v2 does not need: they count.
- *Impossible dates* (e.g. month 13) are "date cannot be read": the report's date and the 3 days before are unknown.
- *Multi-date old-layout rows* (ranges or lists on the row's own line) are treated like summary-row episodes (see
  READER_CHECK.md, units check #52).
- *Wrapped hazard cells* in summary rows: hazard words are joined across lines before the risk test (READER_CHECK.md).

**District cells.** `district_cells.json`: the 0.1° IMERG cells touching each prone district, weighted by their area
inside it (cos-latitude scaled), 303 distinct cell centres in all. The same centres are the forecast sample points
(Open-Meteo returns ECMWF's nearest grid point), about 11 km apart against ECMWF's 9 km grid: close to, but not every
one of, the model's grid points inside a district.
