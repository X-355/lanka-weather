# Schools near main roads and industrial areas: first count, 28 Dec 2026

271 different schools whose place on the map is known (rules in `RULES.md`, name check in `CHECK.md`).

| | Schools |
|---|---|
| Main road within 150 m | 183 (68%) |
| Main road 150 to 500 m away | 72 (27%) |
| Industrial area within 800 m | 84 (31%) |
| Both a main road within 500 m and an industrial area within 800 m | 80 |
| Neither | 12 |

**What this means:** 255 of 271 schools (94%) are within 500 m of a road our rule calls "main". A warning on nearly
every school does not help anyone choose, so the road labels are not going on the site as planned.

**A mistake in the rules:** rule 4 says `primary` roads are A roads. In Sri Lanka the map mostly uses `primary` for
B roads, so the count includes many of them. The count above follows the map types written in the rule. Changing the
definition now, after seeing the numbers, needs new rules; it will not be done quietly.

**Other limits:** 157 of the 271 are only a point on the map, so their distance is rough. "Industrial" on the map can be
anything from a large factory to a small yard; nobody has checked what these areas are. No air was measured here.

Map data © OpenStreetMap contributors (ODbL).

---

## Second count, 28 Dec 2026, about 21:35: names settled, and a look at the industrial areas

Two schools of one name can be different schools (Gurukula College and Gurukula MMV both play cricket). The first count
could mix them up. Now an entry keeps its match only if it is the same kind of school as on the map (`measure.js`),
and the school list itself was cleaned (808 entries). That leaves 251 schools.

| | Schools |
|---|---|
| Main road within 150 m | 166 (66%) |
| Main road 150 to 500 m away | 70 (28%) |
| Industrial area within 800 m | 76 (30%) |
| Neither | 12 |

The road result is the same: 236 of 251 (94%) are within 500 m of a road the map calls main.

**The 147 industrial areas near those schools were then looked at by their map names and tags:**

- 90 have no name, so nobody can tell what they are.
- Half are smaller than about 0.8 hectares, and a quarter are smaller than about 0.1 hectares.
- Among the named ones are a court, water pumping and treatment works, bus depots, a paddy store and a student
  workplace, next to real power stations, oil stores, mills and factories.

**Decision: no school gets a "factories nearby" note.** The label in rule 3 would be untrue for some of these places and
unknown for most. The map also misses factories, so a school without a note would look cleaner than we know.
A useful note needs an official list of industries, not this map.
