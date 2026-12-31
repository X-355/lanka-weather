"""A town has one Sinhala spelling on the site: the labels (i18n.js) and the place list (gazetteer.json) must agree."""
import json
import re
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "site"


def test_one_sinhala_spelling_per_town():
    js = (SITE / "assets" / "i18n.js").read_text(encoding="utf-8")
    block = js[js.index("const SI_NAMES"):]
    labels = dict(re.findall(r'"([^"]+)": "([^"]+)"', block[:block.index("};")]))
    labels |= dict(re.findall(r'"([A-Z][A-Za-z .\'-]+)": \["([^"]+)", "[^"]*"\]', js))
    spellings = {}
    for name, si, *_ in json.loads((SITE / "data" / "gazetteer.json").read_text(encoding="utf-8"))["rows"]:
        if si:
            spellings.setdefault(name, set()).add(si)
    shared = [n for n in labels if n in spellings]
    assert len(shared) > 150
    assert not {n: (labels[n], spellings[n]) for n in shared if labels[n] not in spellings[n]}
