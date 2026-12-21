"""Re-runs Part A's score.py unchanged except for two paths: truth = truth_ds_day_corrected.csv.gz (this folder),
output = reports/experiments/landslide_area_corrected_2026.json. The official result file is not touched.
Labelled: found and run AFTER the Part A result was seen; it does not replace the official verdict."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "..", "score.py")).read()
a = 'f"{ROOT}/data/landslide_events/truth_ds_day.csv.gz"'
b = 'f"{ROOT}/reports/experiments/landslide_area.json"'
assert src.count(a) == 1 and src.count(b) == 1
src = src.replace(a, 'f"{ROOT}/experiments/landslide_area/correction_2026/truth_ds_day_corrected.csv.gz"')
src = src.replace(b, 'f"{ROOT}/reports/experiments/landslide_area_corrected_2026.json"')
g = {"__file__": os.path.join(HERE, "..", "score.py"), "__name__": "__main__"}
exec(compile(src, "score.py(corrected truth)", "exec"), g)
