# Which "feels like" should the site show? (rules fixed before any night number was fetched or compared)

29 Dec 2026, about 00:35 Sri Lanka time.

**Why:** "feels like" is worked out, never measured, and there are several formulas. The site shows two of them side by
side: Open-Meteo's `apparent_temperature` (heat, humidity, wind, sun) as "feels like", and the US heat index (heat and
humidity) for the airport reading. The heat labels on the site (27, 32, 41, 54) belong to the heat index too. One recipe
would be fairer. The candidate is the heat index, worked out from the site's own temperature and humidity.

**What this can and cannot show:** the airports' measured heat index is the yardstick, so the heat index has an
advantage from the start. This is a check of consistency and safety, not proof of how anybody feels.

**Already known:** by day (07:30 to 17:30) both recipes come out about 3 to 4 degrees below the measured heat index
(`experiments/feels_like`). At one place on one night (Katunayake, 28 Dec) the site said 30 and the measured heat index
was 27. Nothing else about the night has been looked at.

- **Data:** Katunayake, Ratmalana, Mattala, Jaffna; 1 Jan 2025 to 27 Dec 2026; every hour with an airport reading.
  Site side: Open-Meteo Historical Forecast archive, default model mix (temperature, dew point, apparent temperature).
- **Day** = 08:30 to 17:30, **night** = 18:30 to 07:30. Each airport counts the same.
- **Error** = average size of the difference from the measured heat index.

**The site changes to the heat index only if all of these hold:**
1. At night its error is at least 0.5 degrees smaller than now.
2. By day its error is not more than 0.5 degrees larger than now.
3. Safety: it does not show a lower heat label than the measured one on more days than now, plus 2 days in 100
   (the day's highest, 08:30 to 17:30, days with at least 8 readings).

If any fails, the numbers stay and only the words change ("about", and that it is worked out, not measured).
The "may feel hotter" note is then rewritten from the result: it gives the day gap of the recipe shown, and appears only
at hours when the measured value was higher on at least 7 days in 10. Results are published either way, and the site
owner sees the change before it goes live.
