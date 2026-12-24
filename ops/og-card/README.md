# Share card (site/assets/og.png)

The picture shown when lankaweatherlab.org is shared (WhatsApp, Facebook, X). 1200×630.

Rebuild: `npm i @fontsource/noto-sans @fontsource/noto-sans-sinhala @fontsource/noto-sans-tamil` in /tmp/ogbuild,
then `python3 build.py && python3 shot.py` (Chrome renders it, so Sinhala and Tamil letters join correctly),
copy og.png to site/assets/, and bump the `?v=` on og:image in site/index.html so apps fetch the new one.
The island is drawn from site/assets/districts.geojson in plain white: it is not a forecast map.
