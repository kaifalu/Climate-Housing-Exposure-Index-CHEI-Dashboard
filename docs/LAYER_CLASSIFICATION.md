# Individual-layer map classification — Fixed Class Thresholds 3.2

## Purpose and scope

Individual-layer maps use fixed, readable class boundaries in the displayed measure's units. The boundaries are defined in advance and stay the same when the selected county, ZIP, precinct, or tract changes. Class counts describe the actual distribution; they are not required to contain equal numbers of tracts or other features.

The same metric uses the same breaks for its 2020 and 2050 levels. All four warming conditions use the same precipitation bands. These common scales make the displayed classes comparable across the supported periods and warming conditions.

This revision retains original source values, underlying projections, geographic membership, inspection and legend interactions, statistics, exports, reports, and the guided workflow. **Combine indicators** keeps its existing percentile-based numeric conditions, selected-category conditions, and All / Any / At least N rules. Fixed compound-hotspot and land-use categories also retain their definitions.

## Fixed sequential classes

The following table lists the interior boundaries, in ascending order. Except for the special parcel rule below, each boundary belongs to the class starting at that boundary: for breaks 1,000, 1,500, 2,000, and 2,500, the five classes are **<1,000**, **1,000–<1,500**, **1,500–<2,000**, **2,000–<2,500**, and **≥2,500**. Missing values remain missing and do not enter a numeric class.

| Individual layer | Interior boundaries | Units and interpretation |
| --- | --- | --- |
| CHEI, 2020 and 2050 | **0.5** | Supplied index: **<0.5** and **≥0.5** |
| Social vulnerability, 2020 | **0.2, 0.4, 0.6, 0.8** | Supplied SVI percentile rank |
| Population, 2020 and 2050 | 2,000; 4,000; 6,000; 8,000 | People per source tract |
| Households, 2020 and 2050 | 1,000; 1,500; 2,000; 2,500 | Households per source tract |
| Employment, 2020 and 2050 | 500; 1,000; 2,000; 5,000 | Jobs per source tract |
| Population density | 1,000; 2,000; 3,000; 4,000 | Source density units; the prepared data do not establish the denominator |
| Single-family housing records by tract | 500; 1,000; 1,500; 2,000 | Supplied source housing records |
| Multi-family housing records by tract | 1; 10; 50; 100 | Whole-record bands: 0; 1–9; 10–49; 50–99; ≥100 |
| Precipitation by tract, at model points, and in the kriging display | 170; 180; 190; 200 | Millimeters of modeled extreme three-day precipitation; shared across all GMT levels |
| Precipitation change, +2.5°C relative to +1.5°C | 5.5; 6.0; 6.5; 7.0 | Percent change, with half-percentage-point steps |
| Single-family or combined housing-grid counts | 100; 200; 400; 600 | Source housing records per 1 km cell |
| Multi-family housing-grid counts | 1; 5; 10; 25 | Source housing records per 1 km cell; whole-record bands preserve information in a sparse count layer |

The small multi-family bands are intentional: these are sparse source-record counts, so hundred-record intervals would hide most positive variation. Housing-grid thresholds are specific to the selected housing type; read the legend whenever the type changes. Housing records are not automatically equivalent to independently verified dwelling units.

### SVI boundaries and interpretation

The five displayed SVI classes are **<0.2**, **0.2–<0.4**, **0.4–<0.6**, **0.6–<0.8**, and **≥0.8**. A value exactly equal to 0.2, 0.4, 0.6, or 0.8 enters the class beginning with that value. The original percentile values remain unchanged.

These are the requested dashboard display bands, not a claim that CDC/ATSDR mandates these five classes. CDC/ATSDR describes SVI as a relative percentile ranking and uses quartiles in its own interactive map, while allowing classifications suited to the question. The supplied source's rank should not be reinterpreted as a newly computed Harris County rank. Consequently, a 0.2-wide band need not contain 20% of Harris County tracts.

### CHEI boundaries and interpretation

The level layers for 2020 and 2050 each use **<0.5** and **≥0.5**. The 0.5 boundary is the requested display split for the supplied index. It is not presented as a validated flood, damage, safety, or regulatory threshold. The signed CHEI-change layer has its own zero-centered classes below.

## Signed change classes

Signed change layers retain five classes with exact zero shown separately. A fixed magnitude `m` separates the smaller and larger decreases and increases:

| Class | Exact comparison |
| --- | --- |
| Larger decrease | Value ≤ −m |
| Decrease | −m < value < 0 |
| No change | Value = 0 |
| Increase | 0 < value < m |
| Larger increase | Value ≥ m |

| Change layer | Fixed magnitude `m` |
| --- | ---: |
| CHEI change, 2050 minus 2020 | 0.05 index units |
| Population change, 2050 minus 2020 | 1,000 people |
| Household change, 2050 minus 2020 | 500 households |
| Employment change, 2050 minus 2020 | 500 jobs |

A class is assigned using the original numerical value, before display rounding. The magnitude boundaries express readable changes in the source units; they do not establish that a change is beneficial or harmful.

### Parcel housing-unit change

The changed-parcel layer uses five explicit classes: **decrease (<0)**, **no change (=0)**, **increase (>0 to <10)**, **increase (10 to <100)**, and **increase (≥100)** housing units. For the supplied whole-unit values, the two middle positive classes read as 1–9 and 10–99 units. The zero class is exact, so a hypothetical positive fractional change would still be an increase. This layer describes the supplied changing-parcel subset, not every parcel in the county.

## Kriging display and source preservation

The application recolors the existing kriging-value arrays in memory using the same fixed precipitation bands as the tract and model-point views. Original raster values, original RGBA files, model-point data, interpolation estimates, geographic extents, and row orientation are preserved. Finite pixels retain the existing alpha value, while missing pixels outside the mapped area remain transparent. The packaged analytical source files are not overwritten by the display recoloring.

**Surface colors describe gridded estimates. Legend counts and clicked-class highlights continue to use the corresponding supplied tract precipitation values.** The selection function therefore retains its existing tract-locator behavior; counts are not raster-pixel counts or areas. A tract's summary value can differ from individual raster cells inside that tract.

## Individual maps and combined screening answer different questions

An individual SVI map now uses the fixed 0.2 boundaries. A combination still compares SVI with the user's selected countywide percentile cutoff. At the default 80th percentile that numeric cutoff is approximately 0.88184 in this supplied dataset. The fixed compound-hotspot product separately retains its original SVI cutoff of 0.88386, precipitation cutoff of 203.603 mm, and household-growth cutoff of 746. None of these combined-screen or fixed-hotspot conditions is replaced by the map's 0.8 display boundary.

Likewise, the individual CHEI map uses 0.5 as its display split, while a selected CHEI input in **Combine indicators** retains the existing percentile rule. The category names used for fixed hotspots and land use are unchanged. Histogram distributions, source-value inspection, and analytical summaries continue to use the original values.

## References

- [CDC/ATSDR SVI frequently asked questions](https://atsdr.cdc.gov/place-health/php/svi/svi-frequently-asked-questions-faqs.html): interpretation of percentile ranks, the agency map's quartile classes, and the absence of mandatory cutoffs.
- [ArcGIS Pro data classification methods](https://pro.arcgis.com/en/pro-app/3.6/help/mapping/layer-properties/data-classification-methods.htm): manual and defined intervals versus quantile classes that balance feature counts.
- [Expanded indicator methods](EXPANDED_INDICATOR_METHODS.md): source fields, support, and tract representations for combined screening.
- [Overlap method](OVERLAP_METHOD.md): the preserved numeric/category combination rules and missing-data denominators.

The map bands are documented display choices. They do not introduce a new exposure index, new projections, or an official decision standard. Consult the source and layer limitations when interpreting them.
