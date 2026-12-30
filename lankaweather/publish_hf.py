"""Publish the model to a Hugging Face model repo, and (optionally) the site to a static Space."""
from __future__ import annotations

import json
import logging
import os
import shutil
import tempfile
from pathlib import Path

from .config import ERA5_DIR, MODELS, REPORTS, ROOT, SITE

log = logging.getLogger(__name__)

DEFAULT_MODEL_REPO = "xi1514r/lanka-weather"
DEFAULT_SPACE_REPO = "xi1514r/lanka-weather"


def _api():
    from huggingface_hub import HfApi

    token = os.environ.get("HF_TOKEN")
    if not token:
        raise SystemExit("HF_TOKEN is not set — add it as a GitHub Actions secret")
    return HfApi(token=token)


def _guard() -> dict:
    if (ERA5_DIR / "SYNTHETIC").exists():
        raise SystemExit("refusing to publish: data/raw/era5 is synthetic")
    meta = json.loads((MODELS / "metadata.json").read_text())
    if meta.get("data_source") == "synthetic":
        raise SystemExit("refusing to publish a model trained on synthetic data")
    return meta


def extras() -> str:
    """The parts added in Dec 2026: the published hybrid, the rain-amount models and the landslide watch."""
    out = []
    try:
        h = json.loads((MODELS / "hybrid.json").read_text())
        names = [i.removeprefix("log1p_") for i in h["rain"]["inputs"][1:]]
        out.append("## Published forecast: hybrid\n\nThe site publishes a logistic correction of the LightGBM probability with "
                   f"day-ahead rain from {len(names)} professional models ({', '.join(names)}), file `hybrid.json`. "
                   "If a newer model (AIFS, GEM) is missing for a district, the earlier 3-model version "
                   "(`rain3` / `heavy3`: ECMWF, GFS, ICON) is used; without ECMWF, the LightGBM probability alone.")
    except Exception:
        pass
    try:
        a = json.loads((REPORTS / "amounts.json").read_text())
        rows = []
        for T, v in a["thresholds"].items():
            b = ((v.get("fair") or {}).get("bootstrap") or {}).get("skill", {}).get("hybrid") or {}
            auc = ((((v.get("fair") or {}).get("imerg") or {}).get("ranking") or {}).get("auc") or {}).get("hybrid") or {}
            rows.append(f"| ≥ {T} mm | {b.get('bss', 0):.2f} ({b.get('lo', 0):.2f} to {b.get('hi', 0):.2f}) | "
                        f"{auc.get('auc', 0):.2f} | {'shown' if v['decision']['show'] else 'not shown'} |")
        out.append("## How much rain: ≥ 10 mm and ≥ 25 mm\n\nSame features and split, files `amount_10.txt`, `amount_25.txt`, "
                   "`hybrid_amounts.json`. Rule fixed in advance: shown only if skill vs calendar odds and the NASA IMERG "
                   "ranking both clear chance on days never seen.\n\n| Threshold | Skill vs climatology (95% range) | IMERG AUC | Site |\n|---|---|---|---|\n"
                   + "\n".join(rows))
    except Exception:
        pass
    try:
        L = json.loads((REPORTS / "landslide.json").read_text())
        rows = [f"| ≥ {T} mm ({v['name']}) | {v['events_test']} | {'passed' if v['decision']['show'] else 'not passed'} |" for T, v in L["levels"].items()]
        out.append("## Landslide rain watch (NBRO warning amounts)\n\nChance of ≥ 75 / 100 / 150 mm, the amounts at which NBRO "
                   "issues landslide warnings (`landslide.json`). None has passed its test fixed in advance yet (too few such "
                   "days), so the site shows the professional forecasts' amounts instead. Re-tested monthly.\n\n"
                   "| Level | Days in test half | Test |\n|---|---|---|\n" + "\n".join(rows))
    except Exception:
        pass
    return "\n\n".join(out)


def _count_places() -> int:
    f = ROOT / "config" / "places.csv"
    try:
        return max(0, len(f.read_text(encoding="utf-8").strip().splitlines()) - 1)
    except OSError:
        return 0


def _count_squares() -> int:
    f = ROOT / "config" / "village_squares.csv"
    return max(0, len(f.read_text(encoding="utf-8").strip().splitlines()) - 1) if f.exists() else 0


def satellite(metrics: dict) -> str:
    """The headline score, as on the site since 19 December 2026: against NASA satellite rain, which no model learned from."""
    a = ((metrics["metrics"].get("imerg") or {}).get("strict") or {}).get("adjusted") or {}
    k = a.get("skill") or {}
    if "hybrid" not in k:
        return ""
    names = {"hybrid": "**Published forecast (hybrid)**", "ecmwf_cal": "ECMWF alone, calibrated",
             "model": "This LightGBM model alone", "markov": "Markov chain (rain today x season)"}
    rows = "\n".join(f"| {n} | {100 * k[i]['bss']:.0f}% ({100 * k[i]['lo']:.0f} to {100 * k[i]['hi']:.0f}) |" for i, n in names.items() if i in k)
    return f"""## Headline score: against NASA satellite rain

Truth: NASA GPM IMERG, at least 1 mm, which no model here learned from. {a['n']:,} district-days,
{a['test_period'][0]} to {a['test_period'][1]}, every forecast first recalibrated to the satellite's rain frequency on earlier days.

| Forecast | Better than the calendar odds (95% range) |
|---|---|
{rows}

On its own, the model in this repo is behind ECMWF. The combination (`hybrid.json`) is what the site publishes.
"""


def model_card(meta: dict, metrics: dict) -> str:
    rain = metrics["metrics"]["rain"]
    comp = metrics["metrics"].get("nwp_comparison")

    def pct(x):
        return "–" if x is None else f"{100 * x:.1f}%"

    rows = "\n".join(f"| {k} | {v['brier']:.3f} | {pct(v.get('bss'))} | {v['auc'] if v['auc'] is None else round(v['auc'], 3)} |"
                     for k, v in rain.items())
    nwp = ""
    if comp:
        nwp = "\n### Versus day-ahead NWP ({} → {}, same rows)\n\n| Forecast | Brier | Skill vs clim | CSI |\n|---|---|---|---|\n".format(*comp["period"])
        nwp += "\n".join(f"| {e['label']} | {e['brier']:.3f} | {pct(e.get('bss'))} | {e['csi'] if e['csi'] is None else round(e['csi'], 3)} |"
                         for e in comp["entries"].values())
    n_places = _count_places()
    places_line = ""
    pl = (metrics["metrics"].get("places") or {}).get("unseen_cells")
    dc = (metrics["metrics"].get("places") or {}).get("district_cells")
    if pl and dc:
        places_line = (f" Towns were tested separately: at {pl['n_towns']} towns in ERA5 cells that contain no training "
                       f"point, test-period skill vs climatology was {pct(pl['model']['bss'])} "
                       f"(district points: {pct(dc['model']['bss'])}).")
    return f"""---
license: mit
tags: [weather, tabular-classification, lightgbm, sri-lanka, precipitation]
library_name: lightgbm
---

# Sri Lanka Weather Lab — next-day rain

Website: https://www.lankaweatherlab.org · Code and nightly record: https://github.com/X-355/lanka-weather

Gradient-boosted trees (LightGBM) predicting the probability of **≥ {meta['targets']['rain_mm']} mm rain tomorrow**
in Sri Lanka, plus a research-only heavy-rain (≥ {meta['targets']['heavy_mm']} mm) model.

**Where it applies.** The model is trained and tested on {len(meta['towns'])} points, one for each district (its capital, except in
Gampaha District, where the point is about 14 km from Gampaha town). The website uses the same model, with each town's own
weather inputs, for {n_places} towns (`config/places.csv`) and, since 29 December 2026, for {_count_squares()} squares of about
11 km that hold the other villages. The village forecasts are a running test, scored once on 10 April 2027.{places_line}

- Version `{meta['version']}`, trained {meta['trained_at']}
- Data: {meta['data_source']}, {meta['data_range'][0]} → {meta['data_range'][1]}
- Honest split by date — train {meta['split']['train'][0]}…{meta['split']['train'][1]},
  validation (early stopping only) {meta['split']['valid'][0]}…{meta['split']['valid'][1]},
  **test {meta['split']['test'][0]}…{meta['split']['test'][1]}**
- Files: `rain.txt`, `heavy.txt` (production refit on all data), `eval/` (the frozen models the scores below come from),
  `metadata.json` (feature list), baseline tables, `metrics.json`, `REPORT.md`.

{satellite(metrics)}
## Against ERA5 (next-day rain, this LightGBM model alone)

The model learned from ERA5, so ERA5 flatters it.

| Forecast | Brier ↓ | Skill vs climatology | AUC |
|---|---|---|---|
{rows}
{nwp}

{extras()}

## Limitations

Training truth is ERA5 reanalysis (~25 km grid), which smooths out showers and underestimates extremes. Against satellite
rain and rain gauges (see `REPORT.md`) skill is lower than against ERA5. Not an official forecast; the heavy-rain model is for research
only. For warnings, use the Department of Meteorology Sri Lanka and the Disaster Management Centre.
"""


def publish_model() -> None:
    meta = _guard()
    metrics = json.loads((REPORTS / "metrics.json").read_text())
    repo = os.environ.get("HF_MODEL_REPO") or DEFAULT_MODEL_REPO
    api = _api()
    api.create_repo(repo, repo_type="model", exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp)
        shutil.copytree(MODELS, t, dirs_exist_ok=True, ignore=shutil.ignore_patterns("rain_v2"))   # rain v2 is still being tested
        for f in ["metrics.json", "REPORT.md", "amounts.json", "landslide.json"]:
            if (REPORTS / f).exists():   # models/ has a landslide.json of its own: the report must not replace it
                shutil.copy(REPORTS / f, t / ("landslide_report.json" if f == "landslide.json" else f))
        shutil.copy(ROOT / "config" / "config.yaml", t / "config.yaml")
        (t / "README.md").write_text(model_card(meta, metrics))
        api.upload_folder(repo_id=repo, repo_type="model", folder_path=tmp,
                          commit_message=f"model {meta['version']}")
    log.info("published model to https://huggingface.co/%s", repo)


def publish_space() -> None:
    _guard()
    repo = os.environ.get("HF_SPACE_REPO") or DEFAULT_SPACE_REPO
    api = _api()
    api.create_repo(repo, repo_type="space", space_sdk="static", exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        shutil.copytree(SITE, tmp, dirs_exist_ok=True)
        (Path(tmp) / "README.md").write_text(
            "---\ntitle: Sri Lanka Weather Lab\nemoji: 🌧️\ncolorFrom: blue\ncolorTo: green\nsdk: static\n"
            "app_file: index.html\npinned: false\n---\n\nResults site for https://github.com/X-355/lanka-weather\n")
        api.upload_folder(repo_id=repo, repo_type="space", folder_path=tmp, commit_message="update site")
    log.info("published site to https://huggingface.co/spaces/%s", repo)
