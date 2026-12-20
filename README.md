# Viae Palaestinae · 1.0.0
Extract and open index.html in a browser. All map layers and calculations run locally. For GitHub Pages use main / root with index.html, .nojekyll, assets and data at the top level. Check the release scope before publishing precise site locations and DAAHL content. Draft software citation in CITATION.cff.

## Inventory and crossings
The 0.7 inventory has been removed. The supplied DAAHL classification has 10,983 rows across seven themes. Joining by SiteNo or a local name/location key yields 8,524 records, including 1,778 with multiple themes. Combined period descriptions give 1,593 records with explicit Hellenistic, Early Hellenistic, Late Hellenistic or Early Roman labels. Map defaults to the 1,018 of these tagged as settlements. Route results cover all categories within the corridor, with a separate period filter. Site dating does not date every structure. Search covers all records. The planner dropdown includes the focus periods and 64 historical crossing points. Use a popup for other sites. The 2 km network snap limit excludes off-road movement. A crossing marker near a route carries no inference of traversal or ancient use. Modelled time applies to the nearest point on the route. Links from 0.10 and 0.11 are accepted with matching data fingerprints. Older links are rejected.

## Sources
- DAAHL, thematic selection and classification supplied by Daniel Sobczyński. Original catalogue URLs retained where supplied.
- 64 points digitised by Daniel Sobczyński from German Vermessungsabteilung maps of Palestine (1918, 1:50,000). Names preserved without assigning a ford, bridge or ferry type from spelling.
- [HydroRIVERS v1.0 EU](https://www.hydrosheds.org/products/hydrorivers), Lehner, B. & Grill, G. (2013), Global river hydrography and network routing: baseline data and new approaches to study the world's large river systems. Hydrological Processes 27, 2171–2186. Regional cartographic extract, minimum upstream area 80 km², main display 300 km². Generalised drainage including possible intermittent flow. [HydroSHEDS terms](https://www.hydrosheds.org/products/hydrosheds).
- [Natural Earth lakes, 1:10m](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-lakes/). Modern reference only. The public map omits modern roads and political boundaries.

## Rebuild and validation
Run scripts/build_context.py with the two original ZIPs, HydroRIVERS EU .shp and Natural Earth lakes ZIP as positional arguments using Python 3 and GDAL. Regenerate the release manifest, counts and contextHash in app.js following any changes. The supplied data files already contain all runtime inputs. Run node --test tests/*.test.cjs and python scripts/build_standalone.py. Do not mix assets from different releases.

## Research project provenance

The roads, source sections, sites and toparchies derive from research for **Travel and Mobility in Hellenistic and Early Roman Palestine (TRAMP)**, hosted by Jagiellonian University, Faculty of History, with principal investigator dr hab. Michał Wiktor Marciak, funded by the National Science Centre (Poland) under SONATA BIS 10, grant **2020/38/E/HS3/00031**. The project examines the period 332 BCE–70 CE. [Official NCN record](https://projekty.ncn.gov.pl/en/?projekt_id=491106).

The reconstruction is documented in Daniel Sobczyński's project notes (2021–2026), including historical cartography, CORONA and other satellite/aerial imagery, ASTER and SRTM least-cost modelling, archaeological settlement and historical textual evidence, non-invasive field verification, and the regional Connections documentation. The network was checked for continuity across Perea, Galilee, Samaria/Judea and Seacoast/Shephelah in February 2026. Individual site provenance is preserved in the records. The supplied project notes are not redistributed with this package.

Selected publications from the NCN project record:
- Marciak, Szypuła & Sobczyński (2023), [In search of ancient pre-Roman imperial roads: state of research and some methodological recommendations](https://doi.org/10.1007/s12520-023-01820-6).
- Marciak, Sobczyński, Abadi, Szypuła, Schwimmer & Čilová (2023), [In search of ancient pre-Roman Imperial roads: a case study of the application of remote sensing in road archaeology in the Southern Levant](https://doi.org/10.3390/rs15184545).

The atlas is a research prototype using the supplied project data. The grant's research provenance does not imply official endorsement of this software or grant a license to publish the data.

## Credits and third-party assets

- Road network, reconstruction source sections and toparchies: supplied research GeoPackage, `PreromanPalestine.gpkg`. Attribution and formal research-data licence to be confirmed with the rights holders.
- Terrain: user-supplied SRTM_DEM.tif (analysis) and SRTM_HS.tif (display), with SHA-256 fingerprints in the generated metadata.
- Coast: derived from QGIS `world_map.gpkg`, derived from Natural Earth 1:10m v4.1.0, dissolved and clipped; Natural Earth data are public domain. The coastline is modern and generalized; inland lakes and historical shorelines are not reconstructed.
- Leaflet (BSD-2-Clause): vendored library and notice in `assets/vendor/leaflet/LICENSE.txt`.
- Nominal mode speeds: Itiner-e documentation (https://www.itiner-e.org/documentation); the local implementation is independent.


## 0.9 research tools
Sites along the journey filters the inventory by DAAHL category. The category table follows the selected date, and the period table follows the selected category across all dates. Counts are non-exclusive. Density is 10 × distinct matching records / route km. Water supply intervals follow the chosen dating and corridor regardless of the category filter. They measure chainage between nearest positions for each continuous encounter with a water record. Start and end gaps are included. Neither potable water nor feature-specific dating is established.

Accessibility uses a precomputed nearest projection in UTM 36N, with a maximum offset selectable up to 2 km. Travel time ends at the snapped point, excluding off-network travel. Rebuild data/snaps.js with node scripts/site-snaps.cjs after changing the network or inventory. Version-specific URL fragments retain analysis filters. Links generated with 0.8 require the corresponding earlier release.

## 0.10 directional travel time
Each DEM interval contributes horizontal distance divided by local speed. Signed grade g is rise/run in metres along the road. The adapted Tobler multiplier is max(0.1, exp(-3.5 × (abs(g + 0.05) - 0.05))). The normalization preserves each nominal speed on level terrain. The floor limits extreme grades. This replaces the earlier unsigned terrain penalty, avoiding double counting. The archived passability array is retained for coverage checks and legacy profile-free data only.

The same curve for carts and animals is exploratory. The model excludes breaks, road surface, loads and weather. It estimates movement over sampled modern terrain, not observed ancient journey times. DEM resolution and noise affect cumulative ascent. Versioned links from 0.9 must be recreated because the cost model changed.

## 0.11 navigation
Journey results use Overview, Compare, Sites and Analysis. The Sites tool displays place filters on the left and matching records on the right. Accessibility has separate Overview, Toparchies and Sites tabs. Each tool retains its map view. The seven site categories are visible in the expanded map legend. On narrow screens the results follow the map. The routing model and dataset are unchanged from 0.10.
