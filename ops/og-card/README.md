# Share card (site/assets/og.jpg)

The picture shown when lankaweatherlab.org is shared (WhatsApp, Facebook, X). 1200×630.

Rebuild: `npm i @fontsource/noto-sans @fontsource/noto-sans-sinhala @fontsource/noto-sans-tamil` in /tmp/ogbuild,
then `python3 build.py && python3 shot.py` (Chrome renders it, so Sinhala and Tamil letters join correctly),
save og.png as a JPG (quality 90) at site/assets/og.jpg, and add or bump a `?v=` on og:image in site/index.html so apps fetch the new one.
Keep the file under 300 KB: WhatsApp may drop the picture when it is heavier (its own guide says under 600 KB).
The island is drawn from site/assets/districts.geojson in plain white: it is not a forecast map.
