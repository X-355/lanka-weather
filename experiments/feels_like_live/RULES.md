# Correcting the daytime "feels like" with the nearest airport's reading (rules fixed before the first save)

29 December 2026. The site owner asked for it to start now and run until 20 January 2027.

**Why:** by day the site's "feels like" (the heat index) is about 3 degrees too low at four airports, mostly because the
forecast's air is too dry (`experiments/feels_like_v2`). Near an airport, a fresh reading could correct it.

**Already seen (so it does not count):** a quick look at 2026 daytime hours gave an average error of 2.85 degrees now and
1.52 with a reading one hour old. That used perfect, on-time archive data. This test uses what a visitor really gets.

## What is saved
About every 30 minutes from 08:00 to 18:00 Sri Lanka time, for Katunayake, Ratmalana, Mattala and Jaffna:
- **Now:** the site's own temperature and dew point (Open-Meteo, the same call as the site).
- **The reading:** the newest airport report the site's own feed has at that moment, however late the feed is.
  A report older than 2 hours is not used; then the corrected number is simply the number now.
Saved rows are public and never changed.

## The corrected number
Temperature now + (airport temperature - the site's temperature at the time of that report); the same for dew point,
never above the temperature. Then the heat index. Nothing is tuned.

## The truth
The first airport report made **after** the save, within 60 minutes (Iowa Environmental Mesonet archive), as a heat index.
So the reading used for correcting is never the one it is marked against.

## It passes only if all of these hold (29 December to 20 January; each airport counts the same)
1. **Better:** the average error is at least 0.5 degrees smaller than now, and it is smaller in at least 95% of 2,000
   redraws of the days.
2. **Nowhere worse:** no airport's average error grows by more than 0.2 degrees.
3. **Not lopsided:** on average it is within 1 degree, high or low.
4. **Safety:** it does not show a lower heat label (27, 32, 41, 54) than the measured one more often than now.
5. **Away from the airport:** Katunayake corrected with Ratmalana's reading, and Ratmalana with Katunayake's (40 km), are
   together no worse than now. This stands in for places near an airport that have no thermometer of their own.

**Enough data:** at least 15 days, and at least 3 airports with 60 or more marked saves. An airport with fewer is left
out. If there is not enough, the result is "not enough data", not a pass.

**If it passes:** places within 25 km of one of these airports get the corrected number by day, when the reading is less than
2 hours old, after the owner has seen it. **If it fails:** the site stays as it is. The result is published either way, once,
after 20 January; nothing is scored before that.

**Limits known now:** December and January are not the hottest months. A pass is checked again in April and May.
The truth is worked out from readings in the shade, not what anyone felt.
