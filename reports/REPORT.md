# Evaluation report

Model `0.1.0+20261203` — data: Open-Meteo ERA5 reanalysis.
Test period (never used for training or tuning): **2022-01-01 → 2026-11-27**, 44,800 town-days.

## Next-day rain (≥ 1.0 mm)

| Forecast | Brier ↓ | Skill vs climatology ↑ | AUC ↑ | Accuracy | POD | FAR |
|---|---|---|---|---|---|---|
| model | 0.127 | 29.7% | 0.897 | 81.9% | 86.5% | 16.2% |
| climatology | 0.180 | 0.0% | 0.797 | 72.8% | 73.9% | 20.6% |
| markov | 0.147 | 18.6% | 0.860 | 79.8% | 83.9% | 17.3% |
| persistence | 0.206 | -14.1% | 0.785 | 79.4% | 82.9% | 17.1% |

## Versus professional forecasts (2025-02-18 → 2026-11-27, 16,100 town-days)

Same rows for every entry. NWP forecasts are day-ahead runs, scored as yes/no (≥ 1 mm forecast).

| Forecast | Type | Brier ↓ | Skill vs clim ↑ | Accuracy | CSI ↑ | POD | FAR |
|---|---|---|---|---|---|---|---|
| Weather Lab (LightGBM) | probability | 0.129 | 26.8% | 81.9% | 0.733 | 86.1% | 17.0% |
| Weather Lab, yes/no at 50% | yes/no | 0.181 | -3.3% | 81.9% | 0.733 | 86.1% | 17.0% |
| ECMWF IFS 0.25° | yes/no (≥1 mm forecast) | 0.188 | -7.3% | 81.2% | 0.738 | 92.1% | 21.2% |
| NCEP GFS | yes/no (≥1 mm forecast) | 0.213 | -21.5% | 78.7% | 0.675 | 77.0% | 15.4% |
| DWD ICON | yes/no (≥1 mm forecast) | 0.235 | -34.0% | 76.5% | 0.624 | 67.9% | 11.4% |
| ECMWF AIFS (AI model) | yes/no (≥1 mm forecast) | 0.162 | 7.5% | 83.8% | 0.774 | 96.5% | 20.4% |
| Canada GEM | yes/no (≥1 mm forecast) | 0.272 | -55.1% | 72.8% | 0.603 | 71.7% | 20.9% |
| Markov | baseline | 0.146 | 16.7% | 79.5% | 0.702 | 83.6% | 18.6% |
| Climatology | baseline | 0.176 | 0.0% | 74.1% | 0.633 | 77.6% | 22.5% |
| Persistence | baseline | 0.209 | -19.2% | 79.1% | 0.693 | 81.8% | 18.1% |

### Error bars (95%, resampling whole days)

Model skill 29.7% (27.4% to 32.1%); Markov 18.6% (16.7% to 20.5%). Model minus Markov: 11.1% (9.8% to 12.2%), 1,792 days.

## Fair comparison with professional forecasts (2026-01-08 → 2026-11-27)

ECMWF is turned into a probability, and the hybrid is fitted, on 2025-02-18 → 2026-01-07 only; every entry is scored on the same 8,100 later district-days.

| Forecast | Type | Brier ↓ | Skill vs clim (95% range) ↑ | AUC ↑ |
|---|---|---|---|---|
| Hybrid: Weather Lab + ECMWF/GFS/ICON/AIFS/GEM | probability | 0.088 | 49.1% (44.8% to 53.4%) | 0.953 |
| Weather Lab (LightGBM) | probability | 0.125 | 27.4% (22.0% to 32.8%) | 0.903 |
| ECMWF IFS 0.25°, as a calibrated probability | probability | 0.129 | 25.3% (19.1% to 30.8%) | 0.906 |
| ECMWF IFS 0.25°, yes/no (≥ 1 mm forecast) | yes/no | 0.203 | -17.4% | 0.785 |
| NCEP GFS, yes/no (≥ 1 mm forecast) | yes/no | 0.211 | -22.5% | 0.790 |
| DWD ICON, yes/no (≥ 1 mm forecast) | yes/no | 0.231 | -34.1% | 0.778 |
| ECMWF AIFS (AI model), yes/no (≥ 1 mm forecast) | yes/no | 0.177 | -2.4% | 0.810 |
| Canada GEM, yes/no (≥ 1 mm forecast) | yes/no | 0.267 | -54.9% | 0.733 |
| Markov baseline | baseline | 0.143 | 17.2% (12.6% to 21.8%) | 0.872 |
| Climatology | baseline | 0.173 | 0.0% | 0.820 |

- hybrid - ecmwf_cal: 23.8% (20.2% to 27.7%); better in 100% of resamples

- model - ecmwf_cal: 2.1% (-4.6% to 8.7%); better in 75% of resamples

- hybrid - model: 21.8% (16.9% to 26.9%); better in 100% of resamples

## Heavy-rain scorecard vs professional forecasts (≥ 50.0 mm)

68 heavy-rain district-days out of 8,100.

| Warning rule | Caught | Missed | False alarms | POD ↑ | FAR ↓ | CSI ↑ | Avg precision ↑ |
|---|---|---|---|---|---|---|---|
| ECMWF forecast ≥ 50 mm | 11 | 57 | 34 | 16.2% | 75.6% | 0.108 | 0.119 |
| ECMWF calibrated, warn at ≥ 30% | 9 | 59 | 29 | 13.2% | 76.3% | 0.093 | 0.119 |
| Weather Lab, warn at ≥ 30% | 2 | 66 | 7 | 2.9% | 77.8% | 0.027 | 0.116 |
| Hybrid, warn at ≥ 30% | 6 | 62 | 14 | 8.8% | 70.0% | 0.073 | 0.176 |
| Hybrid, warn at ≥ 20% | 14 | 54 | 43 | 20.6% | 75.4% | 0.126 | 0.176 |

## Heavy-rain scorecard, all test years (≥ 50.0 mm)

492 heavy-rain district-days out of 44,800.

| Warning rule | Caught | Missed | False alarms | POD ↑ | FAR ↓ | CSI ↑ | Avg precision ↑ |
|---|---|---|---|---|---|---|---|
| Weather Lab, warn at ≥ 20% | 84 | 408 | 145 | 17.1% | 63.3% | 0.132 | 0.212 |
| Weather Lab, warn at ≥ 30% | 38 | 454 | 35 | 7.7% | 47.9% | 0.072 | 0.212 |
| Climatology, warn at ≥ 20% | 0 | 492 | 0 | 0.0% | – | 0.000 | 0.055 |

## Against real rain gauges (NOAA GSOD/GHCN)

20 gauges in 17 districts; day shift 1 (agreement with ERA5 by shift on pre-test years: {'0': 0.673, '1': 0.687}).

**Rain gauges: with the hybrid and ECMWF, out-of-fold**: 2025-02-18 → 2026-11-04, 733 rows on 221 days, identical for every forecast. Rain (≥ 1 mm) on 42.8% of rows here vs 72.6% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2025-06 → 2026-11 (95% range) ↑ |
|---|---|---|
| hybrid | 0.719 (0.680–0.759) | 11.7% (0.6% to 21.1%) |
| model | 0.636 (0.587–0.683) | -3.5% (-17.1% to 7.8%) |
| ecmwf_cal | 0.694 (0.649–0.738) | 1.5% (-14.3% to 15.0%) |
| markov | 0.613 (0.565–0.656) | -9.1% (-24.9% to 3.6%) |

- hybrid - ecmwf_cal: AUC +0.025 (+0.000 to +0.052); adjusted skill 10.2% (3.3% to 18.2%)

- hybrid - model: AUC +0.083 (+0.052 to +0.113); adjusted skill 15.2% (8.4% to 23.0%)

- model - ecmwf_cal: AUC -0.057 (-0.101 to -0.008); adjusted skill -4.9% (-11.4% to 1.6%)

- model - markov: AUC +0.024 (-0.005 to +0.053); adjusted skill 5.6% (2.6% to 9.3%)

**Rain gauges: Weather Lab vs Markov, all days with gauge data**: 2022-01-01 → 2026-11-04, 15,167 rows on 1,159 days, identical for every forecast. Rain (≥ 1 mm) on 37.2% of rows here vs 66.3% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2023-08 → 2026-11 (95% range) ↑ |
|---|---|---|
| model | 0.770 (0.755–0.785) | 7.1% (3.4% to 10.5%) |
| markov | 0.721 (0.708–0.734) | -3.6% (-6.2% to -1.0%) |

- model - markov: AUC +0.049 (+0.040 to +0.057); adjusted skill 10.7% (7.5% to 13.6%)

## Against NASA IMERG satellite rainfall


**NASA IMERG: strict test, later days only**: 2026-01-08 → 2026-11-27, 8,100 rows on 324 days, identical for every forecast. Rain (≥ 1 mm) on 48.3% of rows here vs 54.1% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2026-06 → 2026-11 (95% range) ↑ |
|---|---|---|
| hybrid | 0.894 (0.876–0.908) | 42.1% (36.3% to 47.2%) |
| model | 0.816 (0.790–0.838) | 20.5% (12.4% to 26.3%) |
| ecmwf_cal | 0.854 (0.835–0.872) | 30.6% (23.6% to 36.7%) |
| markov | 0.776 (0.752–0.798) | 11.1% (5.2% to 16.1%) |

- hybrid - ecmwf_cal: AUC +0.039 (+0.031 to +0.048); adjusted skill 11.6% (8.6% to 14.8%)

- hybrid - model: AUC +0.077 (+0.064 to +0.095); adjusted skill 21.7% (17.9% to 25.8%)

- model - ecmwf_cal: AUC -0.038 (-0.057 to -0.021); adjusted skill -10.1% (-14.8% to -5.7%)

- model - markov: AUC +0.040 (+0.029 to +0.051); adjusted skill 9.4% (6.2% to 11.8%)

**NASA IMERG: with the hybrid and ECMWF, out-of-fold**: 2025-02-18 → 2026-11-27, 16,200 rows on 648 days, identical for every forecast. Rain (≥ 1 mm) on 48.4% of rows here vs 57.6% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2026-01 → 2026-11 (95% range) ↑ |
|---|---|---|
| hybrid | 0.861 (0.849–0.872) | 37.0% (32.5% to 41.2%) |
| model | 0.779 (0.764–0.797) | 15.9% (11.5% to 20.8%) |
| ecmwf_cal | 0.825 (0.812–0.838) | 24.9% (19.9% to 29.1%) |
| markov | 0.732 (0.718–0.748) | 7.3% (3.4% to 11.5%) |

- hybrid - ecmwf_cal: AUC +0.035 (+0.029 to +0.043); adjusted skill 12.1% (10.2% to 14.2%)

- hybrid - model: AUC +0.081 (+0.070 to +0.092); adjusted skill 21.1% (18.0% to 24.0%)

- model - ecmwf_cal: AUC -0.046 (-0.060 to -0.032); adjusted skill -8.9% (-12.7% to -5.1%)

- model - markov: AUC +0.047 (+0.040 to +0.056); adjusted skill 8.6% (6.7% to 10.6%)

**NASA IMERG: Weather Lab vs Markov, all days with satellite data**: 2022-01-01 → 2026-11-27, 44,800 rows on 1,792 days, identical for every forecast. Rain (≥ 1 mm) on 46.8% of rows here vs 60.1% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2024-06 → 2026-11 (95% range) ↑ |
|---|---|---|
| model | 0.776 (0.765–0.786) | 19.9% (17.1% to 22.6%) |
| markov | 0.720 (0.710–0.729) | 13.6% (11.3% to 15.8%) |

- model - markov: AUC +0.056 (+0.051 to +0.062); adjusted skill 6.3% (5.1% to 7.6%)

## Heavy rain (≥ 50.0 mm) — research only

Base rate 1.1%. Model Brier skill 9.3%, AUC 0.930, average precision 0.212 (climatology AP 0.055).

## By season

| Season | Model BSS | Markov BSS | Base rate |
|---|---|---|---|
| First inter-monsoon (Mar–Apr) | 24.5% | 15.5% | 55.7% |
| Northeast monsoon (Dec–Feb) | 31.1% | 18.7% | 51.1% |
| Second inter-monsoon (Oct–Nov) | 37.9% | 24.6% | 80.8% |
| Southwest monsoon (May–Sep) | 28.2% | 17.9% | 58.5% |

## By town

| Town | Model BSS | Markov BSS | AUC | Base rate |
|---|---|---|---|---|
| ampara | 30.3% | 20.1% | 0.850 | 57.0% |
| anuradhapura | 25.3% | 14.6% | 0.831 | 51.4% |
| badulla | 39.6% | 26.9% | 0.886 | 56.9% |
| batticaloa | 37.0% | 26.0% | 0.892 | 49.8% |
| colombo | 24.5% | 11.8% | 0.922 | 77.0% |
| galle | 23.5% | 13.4% | 0.904 | 85.2% |
| gampaha | 25.9% | 15.5% | 0.935 | 75.5% |
| hambantota | 32.1% | 20.1% | 0.866 | 45.3% |
| jaffna | 36.9% | 22.9% | 0.879 | 41.2% |
| kalutara | 23.9% | 11.0% | 0.912 | 81.0% |
| kandy | 30.1% | 18.3% | 0.842 | 61.2% |
| kegalle | 27.3% | 17.6% | 0.922 | 70.9% |
| kilinochchi | 35.2% | 23.2% | 0.895 | 34.0% |
| kurunegala | 23.9% | 14.8% | 0.887 | 67.4% |
| mannar | 33.1% | 19.5% | 0.871 | 41.7% |
| matale | 23.7% | 14.4% | 0.836 | 65.7% |
| matara | 19.9% | 11.6% | 0.840 | 81.5% |
| monaragala | 31.4% | 21.8% | 0.851 | 63.7% |
| mullaitivu | 36.4% | 24.0% | 0.893 | 38.9% |
| nuwara_eliya | 27.5% | 16.8% | 0.883 | 75.6% |
| polonnaruwa | 29.9% | 19.2% | 0.868 | 42.1% |
| puttalam | 23.4% | 15.2% | 0.849 | 60.2% |
| ratnapura | 21.6% | 9.4% | 0.857 | 90.3% |
| trincomalee | 32.4% | 20.7% | 0.882 | 43.3% |
| vavuniya | 27.5% | 17.3% | 0.851 | 44.9% |

## Towns the model never trained on (2022-01-01 → 2026-11-27)

66 towns in 41 ERA5 cells that contain no district point; each cell counted once (73,472 cell-days). Baselines from each town's own 2014–2021 data. Coverage: 166 of 166 towns scored.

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
- Home advantage: the model learned from ERA5 and is graded against ERA5, so it has absorbed ERA5's quirks (e.g. its drizzle days); ECMWF, GFS and ICON have not. ECMWF's AI model AIFS, an input to the hybrid since Dec 2026, was itself trained on ERA5, so it shares that home advantage: the NASA IMERG and rain-gauge checks are the fairer test of the hybrid. Treat the head-to-head as indicative until it is repeated against rain-gauge data.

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
