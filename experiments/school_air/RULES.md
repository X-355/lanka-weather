# Schools near main roads and industrial areas (rules fixed before any road or factory was looked at)

Approved by the site owner on 28 Dec 2026, about 21:10 Sri Lanka time. These rules do not change after this.

**Why:** the air-quality number on the site covers squares 10 to 40 km wide. It cannot see smoke from one road or one
factory. This says where our number may be missing something. It does not say the air at a school is bad.

**What was known when this was written:** the site's school list (877 schools that play cricket) holds each town's
centre, not the school. A first try at matching names to OpenStreetMap (OSM) found one clear match for 368 schools,
several for 39 and none for 470. No road or industrial area had been downloaded or looked at.

1. **Main road within 150 m:** "right beside traffic". (California OEHHA: higher traffic pollution within 500 feet.)
2. **Main road 150 to 500 m away:** "some traffic smoke possible". (US EPA review of near-road studies: nitrogen
   oxides are roughly down to background by 500 m.)
3. **Industrial area within 800 m:** "factories nearby". (US EPA School Siting Guidelines, Exhibit 6: first check of
   industrial facilities within about half a mile. It means "look closer", not "bad air".)
4. **Main road** = OSM `motorway`, `trunk` or `primary` (expressways and A roads), not their link roads.
   **Industrial area** = OSM `landuse=industrial` or `man_made=works`. The map has no traffic counts, so a busy B road
   can be missed.
5. **Distance** is the shortest straight line from the school's outline on the map, or from its point if it has no outline.
6. **Matching:** the name must match (generic words such as College, MV and National are ignored, small spelling
   differences allowed) within 8 km of the town centre, and only one school may fit. The method is `match.js`.
   Anything else is "not checked". Never guess, never say "clean" or "safe".
7. **Check before use:** 30 matches drawn at random (seed 20261228) are checked by the site owner and by hand. If more
   than one is wrong, nothing goes live. One we cannot decide is replaced by the next in the draw, and counted here.
8. **On the page:** no factory or company is named and nobody is blamed. The page says that being near a road or factory
   does not prove the air is bad, and that finding nothing nearby does not prove it is clean, because the map has gaps.
   The same check can be offered for any spot through "Use my location".
9. The distances are mostly American; no Sri Lankan ones were found. Counts are published whichever way they come out.

Map data © OpenStreetMap contributors (ODbL). School names and towns only; no exact school locations are stored here.
