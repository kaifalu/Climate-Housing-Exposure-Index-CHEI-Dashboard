"""Fixed display classes for individual dashboard layers.

These breaks are presentation conventions in the source units. They do not
recalculate source values, the composite CHEI, or any overlap/hotspot rule.
The numerical classifier is mirrored by web/layer_classes.js for interactions.
"""
from __future__ import annotations

from copy import deepcopy
import math


def interval(breaks, decimals=0, note=""):
    return {"mode": "interval", "breaks": list(breaks), "decimals": decimals,
            "note": note, "boundaryRule": "lower-inclusive, upper-exclusive"}


def signed(magnitude, decimals=0, note=""):
    return {"mode": "signed", "magnitude": magnitude, "decimals": decimals,
            "note": note, "boundaryRule": "negative outer inclusive; exact zero; positive outer inclusive"}


_PRECIP = interval([170, 180, 190, 200], note="Fixed 10 mm precipitation bands, shared across all four warming levels and precipitation representations. These are display ranges, not storm or flood-risk standards.")
_POP = interval([2000, 4000, 6000, 8000], note="Fixed population-count ranges in people. The same boundaries apply to 2020 and 2050; classes need not contain equal numbers of tracts.")
_HH = interval([1000, 1500, 2000, 2500], note="Fixed household-count ranges with 500-household steps between 1,000 and 2,500. The same boundaries apply to 2020 and 2050.")
_JOBS = interval([500, 1000, 2000, 5000], note="Fixed job-count ranges, shared by the 2020 and 2050 layers. These rounded display groups are not employment-policy thresholds.")
_CHEI = interval([0.5], 1, "Requested two-group CHEI display: below 0.5 and at least 0.5. The split is a display convention, not a validated damage probability or regulatory threshold.")
_GRID = interval([100, 200, 400, 600], note="Fixed housing-record counts per 1 km cell. Single-family and combined views share these bands; the multi-family view uses smaller count bands, shown in its legend.")
_GRID_MF = interval([1, 5, 10, 25], note="Fixed multi-family record counts per 1 km cell. Below 1 identifies zero records in these integer data. These smaller bands differ from the single-family/combined view; records are not verified dwelling units.")

CLASSIFICATIONS = {
    "chei_2020": _CHEI, "chei_2050": _CHEI,
    "svi": interval([0.2, 0.4, 0.6, 0.8], 1, "Fixed 0.2-wide bands of the supplied SVI percentile rank. They are dashboard display bands, not CDC-required categories or equal-count classes within Harris County."),
    "pr_tract": _PRECIP, "pr_points": _PRECIP, "pr_kriging": _PRECIP,
    "pr_change": interval([5.5, 6.0, 6.5, 7.0], 1, "Fixed half-percentage-point bands for the supplied precipitation percentage change. This compares +2.5°C with +1.5°C, not calendar years."),
    "pop_2020": _POP, "pop_2050": _POP,
    "hh_2020": _HH, "hh_2050": _HH,
    "jobs_2020": _JOBS, "jobs_2050": _JOBS,
    "pop_density": interval([1000, 2000, 3000, 4000], note="Fixed 1,000-unit ranges in the supplied density measure. Its denominator is undocumented, so no people-per-area standard is implied."),
    "sf_tract": interval([500, 1000, 1500, 2000], note="Fixed 500-record bands for supplied single-family housing records by tract. Source records are not automatically verified dwelling-unit counts."),
    "mf_tract": interval([1, 10, 50, 100], note="Fixed multi-family record-count bands: zero, 1–9, 10–49, 50–99, and at least 100 records. These are source property records, not verified dwelling-unit totals."),
    "housing_density": {**_GRID, "byHousing": {"single": _GRID, "combined": _GRID, "multi": _GRID_MF}},
    "parcel_hu_change": {"mode": "parcel_change", "breaks": [10, 100], "decimals": 0,
        "boundaryRule": "negative; exact zero; positive intervals with inclusive lower bounds at 10 and 100",
        "note": "Fixed parcel-change groups distinguish losses, exact zero, additions below 10 units, additions of 10–99 units, and additions of at least 100 units. Only supplied changing parcels are shown."},
    "adapt_gap": signed(0.05, 2, "Signed CHEI-change bands separate decreases, exact zero, and increases, with outer bands at ±0.05 index units. The 0.5 split applies only to CHEI level layers."),
    "pop_growth": signed(1000, note="Signed population-change bands separate decreases, exact zero, and increases, with outer bands at ±1,000 people."),
    "hh_growth": signed(500, note="Signed household-change bands separate decreases, exact zero, and increases, with outer bands at ±500 households. Fixed-hotspot thresholds remain separate."),
    "jobs_growth": signed(500, note="Signed employment-change bands separate decreases, exact zero, and increases, with outer bands at ±500 jobs."),
}


def resolve(spec, housing="combined"):
    """Return a non-mutating, actual display specification for one view."""
    resolved = spec.get("byHousing", {}).get(housing, spec)
    return {key: deepcopy(value) for key, value in resolved.items() if key != "byHousing"}


def index(value, spec):
    if value is None or isinstance(value, bool) or (isinstance(value, str) and not value.strip()):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number):
        return None
    if spec["mode"] == "signed":
        magnitude = float(spec["magnitude"])
        return 0 if number <= -magnitude else 1 if number < 0 else 2 if number == 0 else 3 if number < magnitude else 4
    if spec["mode"] == "parcel_change":
        return 0 if number < 0 else 1 if number == 0 else 2 if number < spec["breaks"][0] else 3 if number < spec["breaks"][1] else 4
    return sum(number >= boundary for boundary in spec["breaks"])


def _format(value, decimals):
    return f"{value:,.{decimals}f}"


def labels(spec):
    decimals = spec.get("decimals", 0)
    if spec["mode"] == "parcel_change":
        lo, hi = [_format(value, decimals) for value in spec["breaks"]]
        return {"0": "Decrease · < 0", "1": "No change · = 0", "2": f"Increase · > 0 to < {lo}",
                "3": f"Increase · {lo} – < {hi}", "4": f"Increase · ≥ {hi}"}
    if spec["mode"] == "signed":
        magnitude = _format(spec["magnitude"], decimals)
        return {"0": f"≤ −{magnitude}", "1": f"−{magnitude} < value < 0", "2": "= 0",
                "3": f"0 < value < {magnitude}", "4": f"≥ {magnitude}"}
    boundaries = [_format(value, decimals) for value in spec["breaks"]]
    ranges = ["< " + boundaries[0]] + [lo + " – < " + hi for lo, hi in zip(boundaries, boundaries[1:])] + ["≥ " + boundaries[-1]]
    return {str(i): text for i, text in enumerate(ranges)}


def palette_for(spec, palette):
    n = 5 if spec["mode"] in {"signed", "parcel_change"} else len(spec["breaks"]) + 1
    if len(palette) == n:
        return list(palette)
    return [palette[round(i * (len(palette) - 1) / (n - 1))] for i in range(n)]


def initial_colors(values, palette, layer_id, housing="combined"):
    spec = resolve(CLASSIFICATIONS[layer_id], housing)
    colors = palette_for(spec, palette)
    result = []
    for value in values:
        group = index(value, spec)
        result.append("#d9d9d9" if group is None else colors[group])
    return result


def attach_metadata(layer_meta):
    """Attach presentation metadata without modifying analytical attributes."""
    for key, meta in layer_meta.items():
        if meta.get("kind") in {"seq", "div"}:
            if key not in CLASSIFICATIONS:
                raise ValueError(f"No fixed classification supplied for numeric layer {key}")
            meta["classification"] = deepcopy(CLASSIFICATIONS[key])
    return layer_meta


def surface_rgba(values, palette, layer_id="pr_kriging", alpha=225):
    """Color a supplied scalar raster in memory; source arrays/files stay intact."""
    import numpy as np
    spec = resolve(CLASSIFICATIONS[layer_id])
    if spec["mode"] != "interval":
        raise ValueError("A fixed interval scheme is required for the surface")
    color_hex = palette_for(spec, palette)
    rgb = np.asarray([[int(color[i:i + 2], 16) for i in (1, 3, 5)] for color in color_hex], dtype=np.uint8)
    array = np.asarray(values)
    valid = np.isfinite(array)
    groups = np.searchsorted(spec["breaks"], array, side="right")
    rgba = np.zeros((*array.shape, 4), dtype=np.uint8)
    rgba[valid, :3] = rgb[groups[valid]]
    rgba[valid, 3] = alpha
    # Row order, pixel locations, and transparent missing mask are retained.
    return rgba.view(np.uint32).reshape(array.shape)
