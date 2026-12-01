#!/usr/bin/env python3
"""Check fixed map classes using the actual embedded callback and source arrays.

The JavaScript check executes the shipped Bokeh CustomJS callback in Node with
lightweight renderer/signal stubs. It verifies calculations, legend HTML, and
selection membership, not canvas rendering or CSS geometry.
"""
from __future__ import annotations

import ast
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

import numpy as np
from bokeh.document import Document
from bokeh.model import Model
from bokeh.models import ColumnDataSource, CustomJS

from validate_model_bridge import JSONScripts

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from layer_classification import surface_rgba


def transport_json(text):
    # BokehJS embed_items() calls string.unescape() before JSON.parse().
    # Mirror that single transport decoding pass before Document.from_json;
    # otherwise Python preserves entities inside JavaScript callback strings.
    entities = {"amp": "&", "lt": "<", "gt": ">", "quot": '"',
                "#x27": "'", "#x60": "`"}
    decoded = re.sub(r"&(amp|lt|gt|quot|#x27|#x60);",
                     lambda match: entities[match.group(1)], text)
    return json.loads(decoded)


def load_document(path: Path):
    text = path.read_text(encoding="utf-8")
    scripts = JSONScripts()
    scripts.feed(text)
    documents = {}
    for item in scripts.items:
        if item["attrs"].get("id") == "guided-metadata":
            continue
        candidate = transport_json(item["text"])
        if isinstance(candidate, dict):
            documents.update({key: value for key, value in candidate.items()
                              if isinstance(value, dict) and "roots" in value})
    if not documents:
        match = re.search(r"const docs_json = (.*?);\s*const render_items", text, re.S)
        assert match, f"No embedded document in {path.name}"
        documents = transport_json(ast.literal_eval(match.group(1)))
    assert len(documents) == 1
    return Document.from_json(next(iter(documents.values())))


def primitive(value):
    if isinstance(value, np.ndarray):
        return primitive(value.tolist())
    if isinstance(value, np.generic):
        return primitive(value.item())
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if isinstance(value, (list, tuple)):
        return [primitive(item) for item in value]
    if isinstance(value, dict):
        return {str(key): primitive(item) for key, item in value.items()}
    if isinstance(value, (str, float, int, bool)) or value is None:
        return value
    raise TypeError(f"Unexpected value in validation payload: {type(value)}")


def model_stub(item):
    if isinstance(item, (list, tuple)):
        return [model_stub(value) for value in item]
    if not isinstance(item, Model):
        return primitive(item)
    result = {"name": item.name, "model_type": type(item).__name__}
    for name in ("text", "value", "active", "visible", "width", "height"):
        if hasattr(item, name) and not callable(getattr(item, name)):
            result[name] = primitive(getattr(item, name))
    if isinstance(item, ColumnDataSource):
        result["data"] = primitive(dict(item.data))
        result["selected"] = {"indices": list(item.selected.indices)}
    for name in ("glyph", "nonselection_glyph", "selection_glyph"):
        if hasattr(item, name):
            result[name] = {}
    for name in ("x_range", "y_range"):
        if hasattr(item, name):
            rng = getattr(item, name)
            result[name] = {"start": primitive(rng.start), "end": primitive(rng.end)}
    if hasattr(item, "title"):
        result["title"] = {"text": getattr(item.title, "text", "")}
    return result


def check_rasters(doc, layers, checks, build_name):
    palette = layers["pr_kriging"]["palette"]
    # This oracle deliberately does not call the production classifier or
    # np.searchsorted; independent masks implement the approved display bands.
    def expected_pixels(values):
        values = np.asarray(values)
        valid = np.isfinite(values)
        expected = np.zeros((*values.shape, 4), dtype=np.uint8)
        bands = [values < 170, (values >= 170) & (values < 180),
                 (values >= 180) & (values < 190),
                 (values >= 190) & (values < 200), values >= 200]
        for color, band in zip(palette, bands):
            expected[valid & band, :3] = [int(color[pos:pos + 2], 16)
                                          for pos in (1, 3, 5)]
        expected[valid, 3] = 225
        return expected

    for code in ("15", "20", "25", "30"):
        values = np.load(ROOT / "data" / f"kriging_gmt_{code}_values.npy")
        source = doc.get_model_by_name(f"kriging_source_{code}")
        assert isinstance(source, ColumnDataSource), (build_name, code)
        image = np.asarray(source.data["image"][0])
        actual = image.view(np.uint8).reshape((*image.shape, 4))
        expected = expected_pixels(values)
        assert actual.shape == expected.shape
        assert np.array_equal(actual, expected), (build_name, code, "RGBA bands")
        valid = np.isfinite(values)
        assert np.array_equal(actual[..., 3] != 0, valid)
        assert np.all(actual[valid, 3] == 225)
        assert np.all(actual[~valid] == 0)
        original = np.load(ROOT / "data" / f"kriging_gmt_{code}_rgba.npy")
        original_alpha = original.view(np.uint8).reshape((*original.shape, 4))[..., 3]
        assert np.array_equal(original_alpha != 0, valid), (code, "original mask")
        checks.append({"name": "Every embedded raster pixel matches fixed precipitation classes",
                       "build": build_name, "gmt": code,
                       "shape": list(image.shape), "finite_pixels": int(valid.sum()),
                       "transparent_pixels": int((~valid).sum()),
                       "alpha": 225, "source_row_order_preserved": True})
    values = np.array([[np.nan, -np.inf, np.inf, 169.999, 170, 170.001,
                        179.999, 180, 180.001, 189.999, 190, 190.001,
                        199.999, 200, 200.001]])
    actual = surface_rgba(values, palette).view(np.uint8).reshape((*values.shape, 4))
    assert np.array_equal(actual, expected_pixels(values))
    checks.append({"name": "Production Python raster builder handles exact cutoffs, neighbors and missingness",
                   "build": build_name, "cutoffs": [170, 180, 190, 200],
                   "missing": ["NaN", "-Infinity", "Infinity"]})


def main():
    payload = {"builds": [], "python_checks": []}
    baseline = os.environ.get("CHEI_BASELINE_ZIP")
    if baseline:
        invariant = ["web/overlap.js", "web/combined_view.js", "web/factor_catalog.js",
                     "web/guided.css", "basemap.py"]
        with zipfile.ZipFile(baseline) as archive:
            original_files = {name.split("/", 1)[1]: name for name in archive.namelist()
                              if "/" in name and not name.endswith("/")}
            raw = sorted(name for name in original_files if name.startswith("data/"))
            for name in invariant + raw:
                assert (ROOT / name).read_bytes() == archive.read(original_files[name]), name
        payload["python_checks"].append({
            "name": "Combination engine, workflow styles, basemap and all prepared source data are byte-identical to baseline",
            "baseline_sha256": hashlib.sha256(Path(baseline).read_bytes()).hexdigest(),
            "invariant_code_files": invariant, "prepared_data_files": raw,
            "prepared_data_file_count": len(raw)})
    for name in ("index.html", "advanced_explorer.html"):
        doc = load_document(ROOT / name)
        callbacks = [item for item in doc.models if isinstance(item, CustomJS)
                     and "function updateLayer()" in item.code
                     and "window.CHEI=" in item.code]
        assert len(callbacks) == 1, (name, len(callbacks))
        callback = callbacks[0]
        match = re.search(r"const META = (.*?);\n", callback.code)
        assert match, f"No layer metadata in {name} callback"
        layers = json.loads(match.group(1))
        check_rasters(doc, layers, payload["python_checks"], name)
        payload["builds"].append({
            "name": name,
            "sha256": hashlib.sha256((ROOT / name).read_bytes()).hexdigest(),
            "callback": callback.code,
            "layers": layers,
            "args": {key: model_stub(value) for key, value in callback.args.items()},
        })
    source_files = ["web/layer_classes.js", "layer_classification.py",
                    "web/overlap.js", "web/combined_view.js", "web/factor_catalog.js"]
    payload["source_sha256"] = {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest()
                                for name in source_files}
    outcome = subprocess.run(
        ["node", str(ROOT / "scripts" / "validate_layer_classes.cjs")],
        input=json.dumps(payload, ensure_ascii=False, allow_nan=False),
        text=True, capture_output=True, cwd=ROOT, env=os.environ.copy(), check=False,
    )
    if outcome.stdout:
        print(outcome.stdout.strip())
    if outcome.returncode:
        raise SystemExit(outcome.stderr or f"Node verification exited {outcome.returncode}")


if __name__ == "__main__":
    main()
