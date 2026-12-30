"""Starts experiments/school_air/recount.js from the school check (school_check.yml, by hand)."""
import pathlib, subprocess, sys
sys.exit(subprocess.run(["node", str(pathlib.Path(__file__).parents[1] / "school_air" / "recount.js")]).returncode)
