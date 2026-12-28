# The 30-match check (rule 7), 28 Dec 2026, written before any road or industrial area was looked at

`match.js` on 877 list rows and 5,333 OSM schools: 365 rows with one match (271 different schools, because the list
repeats some), 22 with several, 490 with none. 30 drawn with seed 20261228.

**Result: 29 judged right, 1 wrong. The limit is 1 wrong, so it passes, only just.**

- **Wrong:** St. Sebastian's College, Kandana. The match was the St. Sebastian's in Enderamulla, 6 km away, which is a
  separate school in our own list.
- **How well it was checked:** the site owner could judge 3 (Basilica, Ragama: right; President's, Minuwangoda: right, a
  second map puts it 61 m from ours; St. Sebastian's, Kandana: a different school) and did not know the others.
  Three more were looked up on the web and by nearby place names (Marapola, Batuwatta, Gurukula): nothing against them.
  The other 24 were judged only by name and town. So this is a weaker check than planned.
- **Added after the check, and it can only remove matches:** if schools listed in different towns match the same school on
  the map, only the one listed nearest to it keeps the match. The others become "not checked".
