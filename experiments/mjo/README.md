# MJO index (RMM1, RMM2): not usable for the sea tests

`rmm_2020_on.csv`: the Real-time Multivariate MJO index (Wheeler and Hendon 2004) from the Australian Bureau of
Meteorology (`rmm.74toRealtime.txt`), days from 2020 on, missing values removed. Downloaded by the site owner in his own
browser on 19 Dec 2026 (the Bureau's server refuses GitHub's machines).

**The file ends on 24 February 2024**: the Bureau no longer updates it. It covers none of the sea tests' periods
(Jan 2024 – Dec 2026), so it can't be used. Version 5 of the sea fix did not need it (it stopped at the station check:
`experiments/sea_fix_v5/RESULT.md`). A later version needs an MJO index that is still updated daily (for example the
OLR-based MJO indices published by NOAA), named in that version's rules before it is downloaded.
Source: Bureau of Meteorology, Australia, www.bom.gov.au/climate/mjo/
