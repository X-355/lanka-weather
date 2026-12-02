# Evaluation report

Model `0.1.0+20261202` — data: Open-Meteo ERA5 reanalysis.
Test period (never used for training or tuning): **2022-01-01 → 2026-11-26**, 44,775 town-days.

## Next-day rain (≥ 1.0 mm)

| Forecast | Brier ↓ | Skill vs climatology ↑ | AUC ↑ | Accuracy | POD | FAR |
|---|---|---|---|---|---|---|
| model | 0.127 | 29.7% | 0.897 | 81.9% | 86.5% | 16.2% |
| climatology | 0.180 | 0.0% | 0.797 | 72.8% | 73.8% | 20.6% |
| markov | 0.147 | 18.6% | 0.860 | 79.8% | 83.9% | 17.3% |
| persistence | 0.206 | -14.1% | 0.785 | 79.4% | 82.9% | 17.1% |

## Versus professional forecasts (2024-02-05 → 2026-11-26, 25,550 town-days)

Same rows for every entry. NWP forecasts are day-ahead runs, scored as yes/no (≥ 1 mm forecast).

| Forecast | Type | Brier ↓ | Skill vs clim ↑ | Accuracy | CSI ↑ | POD | FAR |
|---|---|---|---|---|---|---|---|
| Weather Lab (LightGBM) | probability | 0.129 | 27.6% | 81.6% | 0.730 | 86.1% | 17.3% |
| Weather Lab, yes/no at 50% | yes/no | 0.184 | -3.3% | 81.6% | 0.730 | 86.1% | 17.3% |
| ECMWF IFS 0.25° | yes/no (≥1 mm forecast) | 0.177 | 0.3% | 82.3% | 0.748 | 91.3% | 19.5% |
| NCEP GFS | yes/no (≥1 mm forecast) | 0.206 | -16.0% | 79.4% | 0.683 | 77.1% | 14.4% |
| DWD ICON | yes/no (≥1 mm forecast) | 0.241 | -35.8% | 75.8% | 0.610 | 65.6% | 10.2% |
| Markov | baseline | 0.147 | 17.3% | 79.6% | 0.702 | 83.4% | 18.4% |
| Climatology | baseline | 0.178 | 0.0% | 73.6% | 0.624 | 76.1% | 22.4% |
| Persistence | baseline | 0.210 | -17.9% | 79.0% | 0.692 | 81.8% | 18.2% |

### Error bars (95%, resampling whole days)

Model skill 29.7% (27.3% to 32.2%); Markov 18.6% (16.6% to 20.6%). Model minus Markov: 11.1% (9.8% to 12.4%), 1,791 days.

## Fair comparison with professional forecasts (2025-07-02 → 2026-11-26)

ECMWF is turned into a probability, and the hybrid is fitted, on 2024-02-05 → 2025-07-01 only; every entry is scored on the same 12,825 later district-days.

| Forecast | Type | Brier ↓ | Skill vs clim (95% range) ↑ | AUC ↑ |
|---|---|---|---|---|
| Hybrid: Weather Lab + ECMWF/GFS/ICON | probability | 0.100 | 43.5% (39.6% to 47.1%) | 0.938 |
| Weather Lab (LightGBM) | probability | 0.128 | 27.6% (22.8% to 31.7%) | 0.898 |
| ECMWF IFS 0.25°, as a calibrated probability | probability | 0.129 | 27.3% (22.3% to 31.7%) | 0.901 |
| ECMWF IFS 0.25°, yes/no (≥ 1 mm forecast) | yes/no | 0.195 | -9.9% | 0.786 |
| NCEP GFS, yes/no (≥ 1 mm forecast) | yes/no | 0.211 | -19.3% | 0.791 |
| DWD ICON, yes/no (≥ 1 mm forecast) | yes/no | 0.234 | -31.9% | 0.781 |
| Markov baseline | baseline | 0.147 | 17.1% (13.2% to 20.6%) | 0.863 |
| Climatology | baseline | 0.177 | 0.0% | 0.806 |

- hybrid - ecmwf_cal: 16.2% (13.5% to 18.8%); better in 100% of resamples

- model - ecmwf_cal: 0.3% (-4.9% to 5.1%); better in 54% of resamples

- hybrid - model: 16.0% (13.0% to 19.4%); better in 100% of resamples

## Heavy-rain scorecard vs professional forecasts (≥ 50.0 mm)

188 heavy-rain district-days out of 12,825.

| Warning rule | Caught | Missed | False alarms | POD ↑ | FAR ↓ | CSI ↑ | Avg precision ↑ |
|---|---|---|---|---|---|---|---|
| ECMWF forecast ≥ 50 mm | 64 | 124 | 62 | 34.0% | 49.2% | 0.256 | 0.383 |
| ECMWF calibrated, warn at ≥ 30% | 53 | 135 | 29 | 28.2% | 35.4% | 0.244 | 0.382 |
| Weather Lab, warn at ≥ 30% | 22 | 166 | 16 | 11.7% | 42.1% | 0.108 | 0.310 |
| Hybrid, warn at ≥ 30% | 70 | 118 | 64 | 37.2% | 47.8% | 0.278 | 0.486 |
| Hybrid, warn at ≥ 20% | 85 | 103 | 140 | 45.2% | 62.2% | 0.259 | 0.486 |

## Heavy-rain scorecard, all test years (≥ 50.0 mm)

491 heavy-rain district-days out of 44,775.

| Warning rule | Caught | Missed | False alarms | POD ↑ | FAR ↓ | CSI ↑ | Avg precision ↑ |
|---|---|---|---|---|---|---|---|
| Weather Lab, warn at ≥ 20% | 84 | 407 | 145 | 17.1% | 63.3% | 0.132 | 0.211 |
| Weather Lab, warn at ≥ 30% | 38 | 453 | 35 | 7.7% | 47.9% | 0.072 | 0.211 |
| Climatology, warn at ≥ 20% | 0 | 491 | 0 | 0.0% | – | 0.000 | 0.055 |

## Against real rain gauges (NOAA GSOD/GHCN)

20 gauges in 17 districts; day shift 1 (agreement with ERA5 by shift on pre-test years: {'0': 0.673, '1': 0.687}).

**Rain gauges: with the hybrid and ECMWF, out-of-fold**: 2024-02-14 → 2026-11-04, 1,462 rows on 407 days, identical for every forecast. Rain (≥ 1 mm) on 46.4% of rows here vs 75.2% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2025-03 → 2026-11 (95% range) ↑ |
|---|---|---|
| hybrid | 0.698 (0.662–0.731) | 9.6% (2.6% to 16.5%) |
| model | 0.652 (0.617–0.686) | 5.3% (-1.7% to 12.4%) |
| ecmwf_cal | 0.692 (0.658–0.723) | 7.6% (-0.4% to 15.2%) |
| markov | 0.632 (0.597–0.662) | 2.5% (-5.0% to 10.2%) |

- hybrid - ecmwf_cal: AUC +0.005 (-0.009 to +0.019); adjusted skill 1.9% (-0.4% to 4.5%)

- hybrid - model: AUC +0.046 (+0.028 to +0.067); adjusted skill 4.3% (1.8% to 6.8%)

- model - ecmwf_cal: AUC -0.040 (-0.072 to -0.011); adjusted skill -2.3% (-6.2% to 1.7%)

- model - markov: AUC +0.019 (+0.002 to +0.036); adjusted skill 2.8% (0.8% to 5.1%)

**Rain gauges: Weather Lab vs Markov, all days with gauge data**: 2022-01-01 → 2026-11-04, 15,167 rows on 1,159 days, identical for every forecast. Rain (≥ 1 mm) on 37.2% of rows here vs 66.3% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2023-08 → 2026-11 (95% range) ↑ |
|---|---|---|
| model | 0.770 (0.755–0.785) | 7.1% (3.4% to 10.5%) |
| markov | 0.721 (0.708–0.734) | -3.6% (-6.2% to -1.0%) |

- model - markov: AUC +0.049 (+0.040 to +0.057); adjusted skill 10.7% (7.5% to 13.6%)

## Against NASA IMERG satellite rainfall


**NASA IMERG: strict test, later days only**: 2025-07-02 → 2026-11-26, 12,825 rows on 513 days, identical for every forecast. Rain (≥ 1 mm) on 48.1% of rows here vs 57.0% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2026-03 → 2026-11 (95% range) ↑ |
|---|---|---|
| hybrid | 0.848 (0.833–0.863) | 28.8% (23.4% to 34.3%) |
| model | 0.788 (0.768–0.807) | 14.6% (8.3% to 20.5%) |
| ecmwf_cal | 0.831 (0.816–0.846) | 23.7% (17.8% to 29.6%) |
| markov | 0.740 (0.724–0.759) | 5.5% (-0.4% to 11.1%) |

- hybrid - ecmwf_cal: AUC +0.017 (+0.011 to +0.022); adjusted skill 5.1% (3.3% to 6.9%)

- hybrid - model: AUC +0.059 (+0.050 to +0.070); adjusted skill 14.2% (11.9% to 16.7%)

- model - ecmwf_cal: AUC -0.043 (-0.057 to -0.030); adjusted skill -9.1% (-12.8% to -5.6%)

- model - markov: AUC +0.048 (+0.039 to +0.058); adjusted skill 9.1% (6.8% to 11.3%)

**NASA IMERG: with the hybrid and ECMWF, out-of-fold**: 2024-02-05 → 2026-11-26, 25,650 rows on 1,026 days, identical for every forecast. Rain (≥ 1 mm) on 46.1% of rows here vs 57.7% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2025-07 → 2026-11 (95% range) ↑ |
|---|---|---|
| hybrid | 0.845 (0.835–0.855) | 32.3% (28.8% to 35.7%) |
| model | 0.779 (0.765–0.792) | 19.1% (14.9% to 23.2%) |
| ecmwf_cal | 0.833 (0.822–0.843) | 27.9% (24.0% to 31.4%) |
| markov | 0.730 (0.716–0.744) | 12.3% (8.9% to 15.7%) |

- hybrid - ecmwf_cal: AUC +0.013 (+0.008 to +0.017); adjusted skill 4.4% (2.9% to 5.9%)

- hybrid - model: AUC +0.066 (+0.059 to +0.073); adjusted skill 13.2% (11.0% to 15.7%)

- model - ecmwf_cal: AUC -0.053 (-0.064 to -0.042); adjusted skill -8.8% (-12.3% to -5.7%)

- model - markov: AUC +0.049 (+0.042 to +0.057); adjusted skill 6.8% (5.1% to 8.4%)

**NASA IMERG: Weather Lab vs Markov, all days with satellite data**: 2022-01-01 → 2026-11-26, 44,775 rows on 1,791 days, identical for every forecast. Rain (≥ 1 mm) on 46.8% of rows here vs 60.1% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2024-06 → 2026-11 (95% range) ↑ |
|---|---|---|
| model | 0.776 (0.765–0.786) | 20.0% (17.1% to 22.7%) |
| markov | 0.720 (0.710–0.730) | 13.7% (11.2% to 15.8%) |

- model - markov: AUC +0.056 (+0.051 to +0.061); adjusted skill 6.3% (5.1% to 7.6%)

## Heavy rain (≥ 50.0 mm) — research only

Base rate 1.1%. Model Brier skill 9.3%, AUC 0.930, average precision 0.211 (climatology AP 0.055).

## By season

| Season | Model BSS | Markov BSS | Base rate |
|---|---|---|---|
| First inter-monsoon (Mar–Apr) | 24.5% | 15.5% | 55.7% |
| Northeast monsoon (Dec–Feb) | 31.1% | 18.7% | 51.1% |
| Second inter-monsoon (Oct–Nov) | 38.0% | 24.6% | 80.8% |
| Southwest monsoon (May–Sep) | 28.2% | 17.9% | 58.5% |

## By town

| Town | Model BSS | Markov BSS | AUC | Base rate |
|---|---|---|---|---|
| ampara | 30.3% | 20.1% | 0.850 | 57.0% |
| anuradhapura | 25.3% | 14.6% | 0.831 | 51.4% |
| badulla | 39.6% | 26.9% | 0.886 | 56.9% |
| batticaloa | 37.0% | 25.9% | 0.891 | 49.8% |
| colombo | 24.5% | 11.8% | 0.922 | 76.9% |
| galle | 23.4% | 13.4% | 0.904 | 85.2% |
| gampaha | 25.8% | 15.4% | 0.935 | 75.5% |
| hambantota | 32.1% | 20.1% | 0.865 | 45.3% |
| jaffna | 37.0% | 23.0% | 0.880 | 41.2% |
| kalutara | 23.9% | 11.0% | 0.912 | 81.0% |
| kandy | 30.1% | 18.3% | 0.842 | 61.1% |
| kegalle | 27.3% | 17.6% | 0.922 | 70.9% |
| kilinochchi | 35.4% | 23.4% | 0.895 | 34.1% |
| kurunegala | 23.8% | 14.8% | 0.887 | 67.4% |
| mannar | 33.1% | 19.4% | 0.871 | 41.7% |
| matale | 23.7% | 14.3% | 0.836 | 65.7% |
| matara | 19.9% | 11.6% | 0.840 | 81.5% |
| monaragala | 31.4% | 21.7% | 0.851 | 63.6% |
| mullaitivu | 36.5% | 24.1% | 0.894 | 38.9% |
| nuwara_eliya | 27.5% | 16.8% | 0.883 | 75.6% |
| polonnaruwa | 30.1% | 19.3% | 0.868 | 42.2% |
| puttalam | 23.4% | 15.2% | 0.849 | 60.2% |
| ratnapura | 21.6% | 9.4% | 0.857 | 90.3% |
| trincomalee | 32.4% | 20.7% | 0.882 | 43.3% |
| vavuniya | 27.5% | 17.3% | 0.851 | 44.8% |

## Towns the model never trained on (2022-01-01 → 2026-11-26)

66 towns in 41 ERA5 cells that contain no district point; each cell counted once (73,431 cell-days). Baselines from each town's own 2014–2021 data. Coverage: 166 of 166 towns scored.

| Forecast | Brier ↓ | Skill vs climatology ↑ | AUC ↑ |
|---|---|---|---|
| model | 0.144 | 27.3% | 0.874 |
| markov | 0.162 | 17.9% | 0.835 |
| climatology | 0.198 | 0.0% | 0.762 |

Towns sharing a district point's cell (100 towns, 25 cells): model skill 30.3%, Markov 18.6%.

## Cross-check against NASA POWER precipitation

ERA5 and NASA POWER agree on rain/no-rain on 78.4% of test days. Scored against POWER instead of ERA5, the model's Brier skill is 24.0% (Markov 12.7%).

## Caveats

- Truth is ERA5 reanalysis grid-cell rainfall (~25 km), not a rain gauge. It smooths showers, overcounts drizzle days and underestimates extremes.
- The live model reads Open-Meteo's operational analysis for its inputs, not ERA5. The live ledger on the site measures how much that costs.
- NWP forecasts are single deterministic runs scored yes/no, which penalises them under Brier score; compare CSI/POD/FAR for a like-for-like view.
- Home advantage: the model learned from ERA5 and is graded against ERA5, so it has absorbed ERA5's quirks (e.g. its drizzle days); ECMWF, GFS and ICON have not. Treat the head-to-head as indicative until it is repeated against rain-gauge data.

## Top features (share of gain)

- `precip` 33.9%
- `precip_hours` 15.3%
- `rain` 8.1%
- `run_wet` 4.3%
- `town_code` 3.5%
- `rh` 1.8%
- `wetdays30` 1.8%
- `doy_cos` 1.7%
- `isl_trincomalee` 1.3%
- `doy_sin` 1.1%
- `isl_pmsl` 1.1%
- `dep_point` 1.0%
