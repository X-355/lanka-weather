# Is the site's "feels like" too low? (written before any of its numbers were compared)

28 Dec 2026, about 20:30 Sri Lanka time. The heat test (`experiments/heat_hours/RESULT.md`) found that weather models
read too cool at four airports. This checks the number people see on the Weather tab today.

- **What the site shows:** Open-Meteo's `apparent_temperature` (its default model mix), now and as the day's highest.
  It counts heat, humidity, wind and sun, by a different formula from the heat index.
- **Forecast side:** Open-Meteo's Historical Forecast archive, same default mix, hourly, 1 Jan 2025 to 27 Dec 2026.
- **Measured side:** heat index from the airport reports already in `experiments/heat_hours/data/measured.csv.gz`
  (Katunayake, Ratmalana, Mattala, Jaffna), hours 07:30 to 17:30, days with at least 8 of the 11 hours.
- **Compared:** the day's highest value, all days, at each airport. Also the site's own temperature and dew point turned
  into the same heat index, to tell a wrong formula from wrong weather.

**What makes us act:** if the site's highest "feels like" is on average 2 degrees or more below the measured heat index
over the four airports together (each counts the same), or it shows a lower heat label than the measured heat index on
at least 1 day in 3 (labels as on the site: 27, 32, 41, 54), the page must say so. A note only; the numbers are not
changed without a test of their own. Results are published either way and shown to the site owner first.
