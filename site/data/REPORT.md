# Evaluation report

Model `0.1.0+20270101` — data: Open-Meteo ERA5 reanalysis.
Test period (never used for training or tuning): **2022-01-01 → 2026-12-26**, 45,525 town-days.

## Next-day rain (≥ 1.0 mm)

| Forecast | Brier ↓ | Skill vs climatology ↑ | AUC ↑ | Accuracy | POD | FAR |
|---|---|---|---|---|---|---|
| model | 0.127 | 29.6% | 0.896 | 81.8% | 86.4% | 16.2% |
| climatology | 0.181 | 0.0% | 0.796 | 72.8% | 74.2% | 20.8% |
| markov | 0.147 | 18.4% | 0.859 | 79.7% | 83.8% | 17.3% |
| persistence | 0.207 | -14.3% | 0.784 | 79.3% | 82.8% | 17.2% |

## Versus professional forecasts (2025-02-18 → 2026-12-26, 16,825 town-days)

Same rows for every entry. NWP forecasts are day-ahead runs, scored as yes/no (≥ 1 mm forecast).

| Forecast | Type | Brier ↓ | Skill vs clim ↑ | Accuracy | CSI ↑ | POD | FAR |
|---|---|---|---|---|---|---|---|
| Weather Lab (LightGBM) | probability | 0.130 | 26.6% | 81.7% | 0.731 | 85.9% | 16.9% |
| Weather Lab, yes/no at 50% | yes/no | 0.183 | -3.8% | 81.7% | 0.731 | 85.9% | 16.9% |
| ECMWF IFS 0.25° | yes/no (≥1 mm forecast) | 0.186 | -5.4% | 81.4% | 0.742 | 92.3% | 20.9% |
| NCEP GFS | yes/no (≥1 mm forecast) | 0.212 | -20.2% | 78.8% | 0.679 | 77.3% | 15.2% |
| DWD ICON | yes/no (≥1 mm forecast) | 0.236 | -33.7% | 76.4% | 0.625 | 67.9% | 11.2% |
| ECMWF AIFS (AI model) | yes/no (≥1 mm forecast) | 0.162 | 8.4% | 83.8% | 0.776 | 96.6% | 20.2% |
| Canada GEM | yes/no (≥1 mm forecast) | 0.270 | -52.8% | 73.0% | 0.608 | 72.1% | 20.5% |
| Markov | baseline | 0.148 | 16.2% | 79.3% | 0.700 | 83.4% | 18.6% |
| Climatology | baseline | 0.177 | 0.0% | 73.9% | 0.635 | 78.3% | 22.9% |
| Persistence | baseline | 0.211 | -19.8% | 78.8% | 0.692 | 81.7% | 18.2% |

### Error bars (95%, resampling whole days)

Model skill 29.6% (27.2% to 31.9%); Markov 18.4% (16.4% to 20.4%). Model minus Markov: 11.2% (10.0% to 12.4%), 1,821 days.

## Fair comparison with professional forecasts (2026-01-22 → 2026-12-26)

ECMWF is turned into a probability, and the hybrid is fitted, on 2025-02-18 → 2026-01-21 only; every entry is scored on the same 8,475 later district-days.

| Forecast | Type | Brier ↓ | Skill vs clim (95% range) ↑ | AUC ↑ |
|---|---|---|---|---|
| Hybrid: Weather Lab + ECMWF/GFS/ICON/AIFS/GEM | probability | 0.088 | 49.4% (44.9% to 53.4%) | 0.953 |
| Weather Lab (LightGBM) | probability | 0.127 | 26.4% (20.7% to 31.7%) | 0.899 |
| ECMWF IFS 0.25°, as a calibrated probability | probability | 0.128 | 26.0% (20.5% to 31.2%) | 0.906 |
| ECMWF IFS 0.25°, yes/no (≥ 1 mm forecast) | yes/no | 0.200 | -15.7% | 0.781 |
| NCEP GFS, yes/no (≥ 1 mm forecast) | yes/no | 0.212 | -22.4% | 0.790 |
| DWD ICON, yes/no (≥ 1 mm forecast) | yes/no | 0.233 | -34.9% | 0.780 |
| ECMWF AIFS (AI model), yes/no (≥ 1 mm forecast) | yes/no | 0.175 | -1.4% | 0.805 |
| Canada GEM, yes/no (≥ 1 mm forecast) | yes/no | 0.266 | -53.9% | 0.733 |
| Markov baseline | baseline | 0.145 | 15.8% (11.3% to 20.4%) | 0.866 |
| Climatology | baseline | 0.173 | 0.0% | 0.818 |

- hybrid - ecmwf_cal: 23.4% (20.0% to 26.9%); better in 100% of resamples

- model - ecmwf_cal: 0.4% (-5.8% to 6.6%); better in 57% of resamples

- hybrid - model: 23.0% (17.9% to 28.2%); better in 100% of resamples

## Heavy-rain scorecard vs professional forecasts (≥ 50.0 mm)

72 heavy-rain district-days out of 8,475.

| Warning rule | Caught | Missed | False alarms | POD ↑ | FAR ↓ | CSI ↑ | Avg precision ↑ |
|---|---|---|---|---|---|---|---|
| ECMWF forecast ≥ 50 mm | 13 | 59 | 30 | 18.1% | 69.8% | 0.127 | 0.126 |
| ECMWF calibrated, warn at ≥ 30% | 9 | 63 | 24 | 12.5% | 72.7% | 0.094 | 0.126 |
| Weather Lab, warn at ≥ 30% | 1 | 71 | 8 | 1.4% | 88.9% | 0.013 | 0.106 |
| Hybrid, warn at ≥ 30% | 9 | 63 | 16 | 12.5% | 64.0% | 0.102 | 0.218 |
| Hybrid, warn at ≥ 20% | 19 | 53 | 51 | 26.4% | 72.9% | 0.154 | 0.218 |

## Heavy-rain scorecard, all test years (≥ 50.0 mm)

501 heavy-rain district-days out of 45,525.

| Warning rule | Caught | Missed | False alarms | POD ↑ | FAR ↓ | CSI ↑ | Avg precision ↑ |
|---|---|---|---|---|---|---|---|
| Weather Lab, warn at ≥ 20% | 84 | 417 | 154 | 16.8% | 64.7% | 0.128 | 0.207 |
| Weather Lab, warn at ≥ 30% | 38 | 463 | 37 | 7.6% | 49.3% | 0.071 | 0.207 |
| Climatology, warn at ≥ 20% | 0 | 501 | 0 | 0.0% | – | 0.000 | 0.054 |

## Against real rain gauges (NOAA GSOD/GHCN)

20 gauges in 17 districts; day shift 1 (agreement with ERA5 by shift on pre-test years: {'0': 0.673, '1': 0.687}).

**Rain gauges: with the hybrid and ECMWF, out-of-fold**: 2025-02-18 → 2025-08-22, 618 rows on 156 days, identical for every forecast. Rain (≥ 1 mm) on 45.5% of rows here vs 75.4% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2025-05 → 2025-08 (95% range) ↑ |
|---|---|---|
| hybrid | 0.694 (0.642–0.740) | 7.1% (-1.2% to 14.7%) |
| model | 0.619 (0.567–0.667) | -4.3% (-13.7% to 3.7%) |
| ecmwf_cal | 0.679 (0.624–0.724) | 2.3% (-6.7% to 10.5%) |
| markov | 0.609 (0.559–0.661) | -5.7% (-15.8% to 2.9%) |

- hybrid - ecmwf_cal: AUC +0.015 (-0.009 to +0.036); adjusted skill 4.9% (1.5% to 8.2%)

- hybrid - model: AUC +0.075 (+0.043 to +0.110); adjusted skill 11.5% (6.3% to 16.8%)

- model - ecmwf_cal: AUC -0.060 (-0.107 to -0.017); adjusted skill -6.6% (-12.0% to -1.2%)

- model - markov: AUC +0.010 (-0.021 to +0.041); adjusted skill 1.4% (-0.4% to 3.5%)

**Rain gauges: Weather Lab vs Markov, all days with gauge data**: 2022-01-01 → 2025-08-22, 15,052 rows on 1,094 days, identical for every forecast. Rain (≥ 1 mm) on 37.3% of rows here vs 66.4% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2023-07 → 2025-08 (95% range) ↑ |
|---|---|---|
| model | 0.770 (0.757–0.784) | 6.5% (3.0% to 10.1%) |
| markov | 0.722 (0.710–0.734) | -3.7% (-6.0% to -1.0%) |

- model - markov: AUC +0.048 (+0.039 to +0.056); adjusted skill 10.2% (7.2% to 13.1%)

## Against NASA IMERG satellite rainfall


**NASA IMERG: strict test, later days only**: 2026-01-22 → 2026-12-26, 8,475 rows on 339 days, identical for every forecast. Rain (≥ 1 mm) on 50.9% of rows here vs 56.0% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2026-07 → 2026-12 (95% range) ↑ |
|---|---|---|
| hybrid | 0.890 (0.872–0.903) | 39.0% (32.7% to 45.2%) |
| model | 0.811 (0.790–0.832) | 16.4% (8.4% to 23.5%) |
| ecmwf_cal | 0.848 (0.830–0.863) | 28.5% (21.8% to 35.6%) |
| markov | 0.768 (0.747–0.789) | 6.0% (-0.7% to 12.0%) |

- hybrid - ecmwf_cal: AUC +0.041 (+0.034 to +0.050); adjusted skill 10.5% (7.6% to 14.1%)

- hybrid - model: AUC +0.078 (+0.064 to +0.095); adjusted skill 22.6% (18.4% to 27.7%)

- model - ecmwf_cal: AUC -0.037 (-0.056 to -0.020); adjusted skill -12.1% (-17.6% to -7.2%)

- model - markov: AUC +0.044 (+0.031 to +0.054); adjusted skill 10.4% (7.4% to 13.7%)

**NASA IMERG: with the hybrid and ECMWF, out-of-fold**: 2025-02-18 → 2026-12-26, 16,925 rows on 677 days, identical for every forecast. Rain (≥ 1 mm) on 49.1% of rows here vs 58.0% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2026-01 → 2026-12 (95% range) ↑ |
|---|---|---|
| hybrid | 0.860 (0.847–0.872) | 36.1% (31.6% to 40.3%) |
| model | 0.777 (0.759–0.794) | 14.0% (8.8% to 19.1%) |
| ecmwf_cal | 0.826 (0.811–0.838) | 24.4% (19.8% to 28.8%) |
| markov | 0.729 (0.712–0.744) | 5.2% (0.4% to 9.9%) |

- hybrid - ecmwf_cal: AUC +0.035 (+0.029 to +0.041); adjusted skill 11.7% (9.7% to 13.8%)

- hybrid - model: AUC +0.083 (+0.073 to +0.093); adjusted skill 22.1% (18.7% to 25.5%)

- model - ecmwf_cal: AUC -0.048 (-0.061 to -0.035); adjusted skill -10.4% (-14.4% to -6.5%)

- model - markov: AUC +0.049 (+0.039 to +0.057); adjusted skill 8.8% (6.8% to 10.7%)

**NASA IMERG: Weather Lab vs Markov, all days with satellite data**: 2022-01-01 → 2026-12-26, 45,525 rows on 1,821 days, identical for every forecast. Rain (≥ 1 mm) on 47.1% of rows here vs 60.2% in ERA5.

| Forecast | Ranking AUC (95% range) ↑ | Adjusted skill, 2024-06 → 2026-12 (95% range) ↑ |
|---|---|---|
| model | 0.775 (0.765–0.785) | 19.0% (16.0% to 21.8%) |
| markov | 0.719 (0.709–0.729) | 12.6% (10.1% to 14.8%) |

- model - markov: AUC +0.057 (+0.051 to +0.062); adjusted skill 6.5% (5.2% to 7.8%)

## Heavy rain (≥ 50.0 mm) — research only

Base rate 1.1%. Model Brier skill 9.1%, AUC 0.929, average precision 0.207 (climatology AP 0.054).

## By season

| Season | Model BSS | Markov BSS | Base rate |
|---|---|---|---|
| First inter-monsoon (Mar–Apr) | 24.5% | 15.5% | 55.7% |
| Northeast monsoon (Dec–Feb) | 30.5% | 18.2% | 52.2% |
| Second inter-monsoon (Oct–Nov) | 37.9% | 24.1% | 80.4% |
| Southwest monsoon (May–Sep) | 28.2% | 17.9% | 58.5% |

## By town

| Town | Model BSS | Markov BSS | AUC | Base rate |
|---|---|---|---|---|
| ampara | 30.0% | 19.9% | 0.850 | 57.5% |
| anuradhapura | 25.4% | 14.4% | 0.831 | 51.5% |
| badulla | 39.3% | 26.6% | 0.886 | 57.3% |
| batticaloa | 36.5% | 25.6% | 0.891 | 50.3% |
| colombo | 24.4% | 11.9% | 0.920 | 76.8% |
| galle | 23.9% | 13.4% | 0.903 | 85.3% |
| gampaha | 25.5% | 14.6% | 0.933 | 75.2% |
| hambantota | 32.2% | 20.4% | 0.865 | 45.7% |
| jaffna | 36.8% | 22.7% | 0.877 | 41.0% |
| kalutara | 23.9% | 11.2% | 0.910 | 80.9% |
| kandy | 29.9% | 18.2% | 0.841 | 61.5% |
| kegalle | 27.1% | 16.9% | 0.921 | 70.5% |
| kilinochchi | 34.8% | 22.6% | 0.893 | 34.3% |
| kurunegala | 23.9% | 14.2% | 0.887 | 67.0% |
| mannar | 32.8% | 19.4% | 0.869 | 41.6% |
| matale | 23.8% | 14.3% | 0.836 | 65.7% |
| matara | 20.1% | 11.7% | 0.840 | 81.7% |
| monaragala | 31.3% | 21.8% | 0.852 | 64.0% |
| mullaitivu | 36.4% | 23.6% | 0.893 | 39.2% |
| nuwara_eliya | 27.1% | 16.7% | 0.881 | 75.7% |
| polonnaruwa | 29.6% | 18.8% | 0.868 | 42.6% |
| puttalam | 23.4% | 15.4% | 0.848 | 59.9% |
| ratnapura | 21.8% | 9.3% | 0.858 | 90.4% |
| trincomalee | 32.1% | 20.4% | 0.881 | 43.8% |
| vavuniya | 27.7% | 17.1% | 0.851 | 45.0% |

## Towns the model never trained on (2022-01-01 → 2026-12-26)

66 towns in 41 ERA5 cells that contain no district point; each cell counted once (74,661 cell-days). Baselines from each town's own 2014–2021 data. Coverage: 166 of 166 towns scored.

| Forecast | Brier ↓ | Skill vs climatology ↑ | AUC ↑ |
|---|---|---|---|
| model | 0.144 | 27.3% | 0.874 |
| markov | 0.163 | 17.8% | 0.834 |
| climatology | 0.198 | 0.0% | 0.761 |

Towns sharing a district point's cell (100 towns, 25 cells): model skill 30.1%, Markov 18.4%.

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
