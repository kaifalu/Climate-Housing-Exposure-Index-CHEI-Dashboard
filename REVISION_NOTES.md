# Fixed Class Thresholds 3.2 — revision notes

## Current revision: fixed individual-layer classes

The individual-layer legends previously used data-dependent quantile breaks, often showing unrounded thresholds and almost equal tract counts. This revision gives those displays explicit, readable boundaries in the source units.

- SVI uses five bands: **<0.2**, **0.2–<0.4**, **0.4–<0.6**, **0.6–<0.8**, and **≥0.8**.
- CHEI levels in 2020 and 2050 use **<0.5** and **≥0.5**.
- Population, households, employment, density, and housing counts use documented rounded boundaries. The same metric retains its scale across 2020 and 2050.
- Precipitation uses common fixed millimeter bands across all warming levels and representations. The kriging display is recolored in memory from the existing values; original source files and estimates are retained.
- Signed changes retain explicit decrease, exact-zero, and increase classes with fixed magnitudes. Parcel housing-unit change separates decreases, exact zero, and three positive-change bands.
- Interval inclusivity is explicit. Class counts follow the data and are not forced to be equal.

The changes apply to individual-layer display grouping. The expanded catalogue, five-step workflow, geographic selection, legend interactions, inspection, summaries, exports, reports, and basemap options are retained. **Combine indicators** keeps its existing percentile and category conditions and All / Any / At least N rules. Supplied CHEI values, fixed hotspot definitions, and original analytical data are preserved.

The requested SVI bands are described as dashboard display choices, not mandatory CDC classes. CHEI's 0.5 display split is not presented as a validated risk threshold. [LAYER_CLASSIFICATION.md](docs/LAYER_CLASSIFICATION.md) records all boundaries and their interpretation. Current `qa/` records identify the validation actually performed; this revision note does not imply that earlier visual checks apply to the new classes.

## Previous release: Expanded Indicators 3.1

### Why the 3.1 revision was made

The previous street-tile provider displayed an “API KEY REQUIRED” message, and the main combination checklist exposed only a small subset of the supplied layers. Release 3.1 replaced the default background with embedded map geometry and expanded the guided combination catalogue.

### Changes introduced in 3.1

- Both guided and advanced maps start with embedded boundaries and no external tile requests. Hosted HTTP(S) pages offer an explicit OpenStreetMap street option with attribution; local-file use stays offline.
- The grouped, searchable checklist now offers **17 indicator families**, covering the **26 original analytical layer keys** through supported periods and housing types.
- Added choices include CHEI, population density, single-family and multi-family tract records, model-point precipitation, the tract counterpart of the climate surface, precipitation change, housing-grid concentration, housing-point records, fixed hotspot patterns, and changed-parcel land use.
- Numeric inputs use their countywide high-value cutoffs. Hotspot and land-use inputs use one or more selected category names. All, Any, and At least N can combine both types.
- Exact duplicate source fields are rejected. Related but different inputs remain selectable with dependence and interpretation notes.
- Per-input periods, housing types, category choices, source support, missingness, and matching conditions carry through results and exports.
- The print action is **Print screening brief**. Larger combinations can require more than one page.

The five-step sequence remains **Location → Precipitation → Indicators → Periods & rules → Results**, with one editable panel at a time. The earlier full-controls interface remains available as `advanced_explorer.html`.

### Analytical boundaries retained from 3.1

New tract summaries are documented in [EXPANDED_INDICATOR_METHODS.md](docs/EXPANDED_INDICATOR_METHODS.md). Model-point means leave unobserved tracts missing. Grid medians use whole intersecting cells. Combined housing-point screening uses full supplied tract record counts, not sampled markers. Land-use categories describe the changing-parcel subset, not the complete land inventory. Kriging combinations use existing tract precipitation, with no raster-pixel extraction.

Original analytical fields, supplied CHEI, and fixed hotspot definitions are retained. No projections or synchronized climate/calendar-year scenarios are generated. Every selected input must be valid for a tract to enter the evaluated denominator. ZIP/precinct screens retain whole intersecting tracts.

### Documentation and verification for 3.1

The 3.1 README, guided user guide, technical notes, deployment instructions, and method notes documented that release; current documents incorporate the 3.2 class changes. Read current `qa/` reports for executed checks and their scope. Data, engine, Bokeh-model, and DOM/state validation are distinct from graphical browser verification; earlier screenshots and pass counts do not certify this interface's visual layout, street-tile delivery, or print pagination.
