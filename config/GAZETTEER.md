# config/gazetteer.csv — place finder for the Weather tab

1,765 Sri Lankan towns and villages with Sinhala and Tamil names, postcodes and coordinates.

Source: [madurapa/sri-lanka-provinces-districts-cities](https://github.com/madurapa/sri-lanka-provinces-districts-cities)
(MIT licence, © 2016 Maduka Jayalath), 2,155 entries. Cleaned as follows:

1. **Fallback coordinates removed.** 287 entries shared their exact coordinates with other places (39 sat on
   Kurunegala town), i.e. they had been geocoded to a town centre. Only the place that town centre belongs to was kept.
2. **District from location.** Each point was tested against the district boundaries (the same map the site uses,
   geo-referenced so that all 25 district capitals fall inside their own district).
   - Inside, or just off the coast of, the listed district: kept (1,678).
   - In a neighbouring district within 12 km of the listed one: kept, with the district it lies in
     (`district`) and the listed one kept as `postal_district` (87). These are mostly postal-area labels.
   - More than 12 km from the listed district: dropped (103), because the coordinates most likely belong to a
     different place with the same name.

The 166 towns in `places.csv` (which get the nightly model forecast and the backtest) are listed in the place finder too.

## Grama Niladhari divisions — `config/gn_divisions.csv` (monthly)

Sri Lanka's ~14,000 GN divisions from the official administrative boundaries (COD-AB, Survey Department of
Sri Lanka and OCHA, [HDX](https://data.humdata.org/dataset/cod-ab-lka), CC BY-IGO). Each division is placed at
a point guaranteed to lie inside it, filed under its official district, with Sinhala and Tamil names where the
dataset has them. A division is left out of the finder when a postal town or OpenStreetMap place with the same
name lies within 3 km.

## OpenStreetMap places — `config/osm_places.csv` (monthly)

Named city/town/suburb/village/hamlet/neighbourhood points from OpenStreetMap (© OpenStreetMap contributors,
ODbL) via the Overpass API, district by point-in-polygon against `config/districts.geojson`; places outside
Sri Lanka and duplicates of postal towns within 3 km are dropped.

## Corrections — `config/name_fixes.csv`

The source lists contain mistakes: neighbouring villages with each other's names, North where the map says South, machine
translations. Each correction is one row with the reason, and works only while the source still has the old value, so the
monthly refresh neither undoes it nor corrects twice. Where both names of a pair were mixed up and nothing shows which
spot is which, the names are made to agree and the row says "unconfirmed". Two rules run on the whole list: Sinhala names
that the official list cuts off in the middle of a direction word are completed, and a place that lies 300 m or
more inside another district on the official map gets that district (125 places on 30 December 2026), as does one whose five
nearest official divisions all agree with the nearest within 600 m.

## Official names — `config/moha_gn.csv`, `config/moha_villages.csv` (started by hand)

14,020 Grama Niladhari divisions and 52,488 villages with their Sinhala, Tamil and English names, from the Ministry of Home
Affairs' [LIFe code lists](http://www.moha.gov.lk:8090/lifecode/home), read on 30 December 2026 (`python -m lankaweather
moha`). The LIFe code is the same number as the boundary data's pcode, so names join their divisions; a name is used only
when it also agrees with the division's English name, because some places are numbered differently in the two lists. The
villages have no positions of their own: they show which division a place belongs to, and that moved 23 places on our list.

**30 December 2026, every pin checked.** All 13,978 divisions lie inside their own divisional secretariat. Every postal town was
compared with the official places of that name and with the towns that have the neighbouring postcodes: 93 sat on another village
with the same name (Hakmana near Kandy, Rathgama near Ratnapura) and were moved where both agreed. Another 34 were 2.5 to 6 km off
the town centre and were moved where two other sources agreed. The position of a division is the middle of its area, so a village
can be a few kilometres from it. Later the same day the addresses in the Ministry of Education's
school list settled six more (Kannakipuram, Muriyakadawala, Halmillawa Dambulla and Maldeniya moved; Kolongoda and Gambirigaswewa
were right) and Sudanapura was placed between its postcode neighbours in Maharagama. Not settled: Mahiyampathy, Rambukwella 20128.

**Two forecast towns, 30 December 2026.** Ragala's forecast point moved from 6.99 N 80.79 E (next to Nuwara Eliya) to the town at
7.0118 N 80.8573 E, 8 km away, from the evening forecast of 30 December on; its backtest numbers are the old point's until the
next retraining. The point called Nedunkeni (8.95 N 80.63 E) is 13 km from that town. It stays where it is and is now called
Pudavaikaddikulam, the village next to it, so its forecast and its record go on unchanged. Moving it would have changed the
comparison of one square (90_806) in the village rain test in the middle of the test. Neither change touches that test: the 466
squares, and the nearest forecast town of each, are the same as before.

**Schools, clubs and grounds, 30 December 2026.** Every school in `site/data/schools.json` was compared with the Ministry of
Education's 2024 list of 10,060 government schools (address, zone, division) and, by distance only, with OpenStreetMap
(`experiments/schools/moe_check.py`, started by hand; no school's own position is kept). Town corrections are in
`config/school_fixes.csv` and are applied whenever the list is rebuilt. Private and international schools are not on the
Ministry's list, so their town is the cricket association's word. The Dambulla and Hambantota stadiums were 2.0 and 2.6 km off on
the Cricket tab; the running test (`lankaweather/blocks_record.py`) keeps its old points, because the European model it uses
gives the same numbers at both. Twenty-three towns near a district border now carry the right district, which also decides
whose official warnings they show (209 places over the whole day, counting the villages).

**Full audit, 30 December 2026.** 22 places that were on the list twice (same name and district, less than 1 km apart) are now
listed once (`one_of_each` in `lankaweather/build_site.py`), which leaves 18,481. Four Sinhala names that were cut off in the
source now have the Ministry's name.
