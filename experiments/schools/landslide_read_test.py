"""Runs lankaweather/landslide_warnings.py --test from the by-hand check (school_check.yml), which can reach dmc.gov.lk."""
import os, pathlib, subprocess, sys
sys.exit(subprocess.run([sys.executable, "-m", "lankaweather.landslide_warnings", "--test", os.environ.get("LISTS") or "2026"], cwd=pathlib.Path(__file__).parents[2]).returncode)
