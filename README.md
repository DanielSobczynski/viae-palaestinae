# Viae Palaestinae — Ancient road atlas & journey planner

**Research prototype v0.7.** A self-contained, static Web GIS using the supplied research dataset `PreromanPalestine.gpkg`. The English name is provisional.

## Run locally

Unzip the archive and open `index.html` in a recent browser (Chrome, Firefox or Edge). The offline map, road data, routing engine, and Leaflet are loaded from local files, so no build step, backend, account or API key is required. No internet basemap or external web request is needed. Offline hypsometric relief from the supplied SRTM DEM and an independently adjustable supplied SRTM hillshade are bundled with this release.

Alternatively, run a local server in the project directory:

```bash
python -m http.server 8000
```

Open <http://localhost:8000>.

## Features

- Three-panel desktop layout: journey setup on the left, map and elevation profile in the centre, journey statistics, comparisons and downloadable route-site inventory on the right. Smaller screens stack the results below the profile.
- Sampled elevation profile labelled with departure and destination and their estimated elevations. Hover or use the keyboard to inspect route chainage, elevation and corresponding map location. Gold markers indicate the nearest point to each site matching the route corridor filter.
- Interactive historical road atlas with zoom, pan, scale, network overview, centralized nearest-feature identification independent of renderer stacking, selected road/source or settlement highlighting, and source-category filtering. Click a road or calculated route to inspect the matching source section, reported length, evidence and record ID; when sections overlap, select another record in the popup. Click sites to inspect their original source, dating, type, size, comments and coordinates. Nearby records can be selected individually.
- Settlement symbols use a contrasting teal fill and light outline, with zoom-dependent point sizes. Decluttered settlement names appear at zoom level 12 and above, following visible inventory filters and highlighted route sites.
- PNG map export redraws the current map extent and active layers at up to 2× screen resolution, with the route, feature highlights, visible labels, terrain, title, scale bar, north arrow, legend and attribution. Map controls and popups are deliberately not included. Use View route or Network overview before exporting to frame a different extent. The PNG is a cartographic image, not a georeferenced raster; the existing GeoJSON downloads supply the route and site geometries.
- Profile exports: 1800 × 780 PNG chart with endpoint elevations, objective, distance, ascent/descent and route-site markers, plus CSV with all sampled chainages, elevations, coordinates, route details, DEM resolution and dataset fingerprints. Missing elevations remain empty.
- 39 centres of toparchies and the archaeological inventory as route endpoints, or choose arbitrary map points near any reconstructed road using the crosshair buttons. The point is snapped to the road; the distance to the clicked location is not included.
- Dijkstra routing with three objectives: shortest distance, fastest journey (isotropic slope-adjusted time), and least ascent (directional cumulative positive elevation change, distance tie-breaker). Compare route outcomes, reverse direction, fit routes and export GeoJSON. Estimate travel times for four terrestrial modes, adjust travel hours/day, and compare time across modes. Route exports include the selected objective, ascent, descent and time/model metadata.
- Search and filter 1,519 archaeological sites and 39 toparchies by name, type, and supplied dating descriptions. The site layer updates with the search filters. The inventory includes later and undated records.
- 111 road records and 387 road-source sections with original source codes. Source toggles currently affect visualization, not the routing cost.
- Study-region shell from modern coastline, continuous elevation colours from the SRTM DEM and a separately adjustable SRTM hillshade (35% opacity by default). Both display rasters use the full supplied extent with a gradual 24 km outer-edge fade into neutral land. No modern road map, no invented terrain beyond coverage.
- About the atlas documents TRAMP research provenance, project funding, the road reconstruction method, recorded archaeological inventory sources and selected publications.
- Route-corridor site inventory: adjustable radius (100 m, 250 m, 500 m, 1 km, 2 km, 5 km), descriptive dating filter, matching sites highlighted on the map, ordered by nearest-point chainage along the journey. CSV and GeoJSON downloads contain site ID, original source metadata, geographic coordinates, chainage, offset, radius, dating filter and route objective.

### New in v0.7
- **Ordered itineraries:** up to 12 intermediate stops chosen from archaeological sites, toparchies or the map, with reorder/remove controls, leg-by-leg distances and times, and numbered stop markers on the map and elevation profile. Swapping the journey reverses the stop order. Site-to-network offsets are displayed (maximum 2 km); off-network travel is not included.
- **Shareable scenarios:** open Share journey link or Share accessibility link, then copy the URL. Its fragment contains the route endpoints (including edge fractions), settings, atlas version and full input fingerprints. Opening it in the same release reconstructs the scenario. Local preview links are not public URLs; use the hosted page for sharing. A version/hash mismatch is rejected rather than silently recalculated.
- **Alternative route display:** Show alternatives on map overlays distinct shortest-distance, fastest-time and least-ascent paths in contrasting colours. Shared sections can coincide with the selected route. Identical traversed edge sequences are not drawn twice.
- **Evidence statistics:** exclusive source-code combinations and overlapping per-code coverage, in kilometres and percentages, plus CSV. Source portions are assigned in projected EPSG:32636 using 3 m perpendicular distance, 20° angular alignment and source-segment extent; unmatched portions stay explicit. Full network matched length is 99.95% under these criteria. This is a geometric association, not a reconstruction-confidence score.
- **Accessibility:** calculate one-way minimum moving time from a chosen origin (1–72 hours, four modes). The four coloured line bands show reachable road fractions, without inventing off-network polygons. Download reachable edges and time bands as GeoJSON and reached toparchies as CSV. The model includes only graph travel; all stops and rest time are excluded.
- **Versioned research exports:** route GeoJSON, site CSV/GeoJSON, evidence CSV and sampled profile CSV include atlas and dataset versions plus input hashes and ordered stops. The About panel gives a provisional citation. The dataset snapshot identifier is atlas-assigned, not an official research-project data release designation.

## Reproduce the data build

The raw research GeoPackage is not included in this archive. The generated JS asset contains the transformed road and site geometries and relevant attributes, graph and dataset fingerprint. This is intentionally local-file compatible (no fetch required).

Requirements: Python 3, GDAL Python bindings (`osgeo`), NumPy, SciPy, pyproj.

```bash
python scripts/build_data.py /path/to/PreromanPalestine.gpkg --world-map /path/to/world_map.gpkg
node scripts/build_evidence.cjs
node tests/research.test.cjs
node tests/routing.test.cjs
node tests/terrain-and-sites.test.cjs
node tests/elevation-profile.test.cjs
node tests/identify-and-profile-export.test.cjs
python tests/corridor_crosscheck.py
```

The optional world-map source is QGIS's bundled Natural Earth-derived `world_map.gpkg`. If unavailable, the build omits the geographic outline. The builder reads the original GeoPackage without changing it.

## Build the terrain asset

The supplied SRTM_DEM.tif is a single-band raster in EPSG:4326 with 1 arc-second cells. The user-supplied SRTM_HS.tif is a separate grayscale hillshade in EPSG:4326, with NoData=255. Both raw rasters are excluded from the archive; the atlas includes independent land-masked display copies of the elevation tint and hillshade, and calculated terrain costs and profiles from the DEM. Rebuild with the georeferenced DEM and elevations in metres.

Requires Python packages GDAL, NumPy, pyproj and Pillow:

```bash
python scripts/build_terrain.py /path/to/SRTM_DEM.tif --hillshade /path/to/SRTM_HS.tif --source "SRTM DEM (user-supplied 1 arc-second GeoTIFF)" --resolution 90 --image-size 4800 --edge-fade-km 24
python scripts/build_standalone.py ../ViaePalaestinae_v0.6_preview.html
```

The script generates `data/terrain-data.js` containing local, embedded elevation-tint and hillshade images (no web calls), slope passability per graph edge, directional ascent/descent per edge, node elevations, per-edge elevation samples, and both raster fingerprints. The v0.5 build uses a 90 m analysis cell and separate 4047 × 4800-pixel display images; slope and elevation cover every one of the 23,252 graph edges. The default 90 m processing cell is a model setting; choosing 30 m is possible for an appropriately resolved source DEM. The raster is warped into UTM 36N, slope is calculated as percent rise, and equal-distance midpoint samples at intervals no greater than half a raster cell are averaged along each edge. Incomplete samples result in a null passability for that edge. The script reports both total edge-length coverage and count coverage. Both display images are warped directly from the supplied 1 arc-second rasters over the full DEM footprint to Web Mercator with bilinear resampling, encoded as WebP (quality 92), and masked to the generalized modern land outline. A continuous muted colour ramp maps DEM elevations to greens, tan and pale summit tones. Smoothstep alpha feathering over approximately 24 km of the outer raster footprint avoids a hard rectangular edge; no elevation is extrapolated outside coverage. The hillshade remains grayscale, shown at 35% opacity by default with a user-controlled slider and checkbox independent of the DEM layer. Without --hillshade, the builder can generate a hillshade from the DEM analysis crop instead. For ascent/descent, bilinear elevation samples include both endpoints and regular intervals of at most the processing cell size. Positive and negative differences are accumulated separately; direction swaps gain and loss. For map-picked endpoints on an edge, ascent and descent use the interpolated samples of the traversed portion; time costs remain prorated. The chart follows the directed edge samples and uses cumulative edge distances for chainage. Positions are interpolated within edge segments. The current build preserves all v0.4 analytical arrays exactly, including the edge costs and profile samples. The original source is not changed.

## Model / scientific limitations

- The graph connects **identical projected XY vertices** on the original `roads` polylines, not all geometric crossings. It contains 22,774 vertices and 23,252 unique undirected edges (one connected component). An edge's distance is computed on WGS84 using the ellipsoidal geodesic between consecutive vertices; lengths along routes are sums of these distances. Identical vertex-to-vertex segments are deduplicated.
- A map-selected endpoint is projected onto its closest road edge in EPSG:3857 and attached by proportional edge lengths. This small-segment interpolation is approximate; no off-network walking connector is asserted. The picker rejects distant clicks and requires selection near a road.
- The underlying data are 111 named road corridors. Multiple named roads can share the same segment, so the sum of named-road lengths double-counts shared parts.
- A separate layer describes reconstruction source combinations (LCP, RIR, OR and FIELDWORK). Source definitions and an evidence-aware weighting model have not yet been provided. Colours do not encode reliability.
- Settlement dates are preserved as descriptive text. The filters are textual, not precise temporal intervals. Archaeological sites not directly on the network are not automatic route endpoints.
- Nominal speeds follow the [Itiner-e routing documentation](https://www.itiner-e.org/documentation): walking 4 km/h, ox cart 2 km/h, pack animal 4.5 km/h, horse courier 6 km/h. The travel budget (6, 8, 10 or 12 moving hours/day) is a configurable scenario, not an asserted historical practice.
- In the absence of a full DEM-derived slope asset, time is distance divided by nominal speed: a flat-terrain scenario. With a DEM, time is the sum of edge distance divided by nominal speed and a dimensionless passability multiplier. Based on the [Itiner-e methodology](https://github.com/pazadam/Itiner-e--The-Digital-Atlas-of-Ancient-Roads#passability-modifier), this implementation uses mean positive terrain grade sampled along each edge; M=1 for grade ≤ 6%, otherwise M=max(0.1, exp(-3.5 × grade)). This is an isotropic travel-friction model, not directional longitudinal road grade. For partially covered routes, the displayed time reverts to the explicitly labelled flat-terrain scenario rather than silently mixing known and unknown slopes. Fastest-time routing requires complete edge coverage.
- Estimated cumulative ascent/descent are derived from the modern DEM at 90 m and are not measurements of historical road grades. Least ascent minimises total directional positive elevation change, with distance as a tie-breaker; this can lead to substantial detours. Moving time excludes rests and overnight stops. No palaeo-topographic reconstruction or exact historical itinerary is asserted.
- Site selection uses EPSG:32636 planar distances to the selected polyline segments. Chainage is interpolated along graph geodesic edge lengths. Radius is a corridor distance, not a detour or an inferred historical visit. All inventory records are included by default, including later and undated records; text-based dating filters can narrow the inventory. Data rights and coordinate sensitivity must be confirmed before publishing.
- Journeys are possible routes constrained by the reconstruction, not proven historical routes or routes demonstrably travelled by Jesus. This is not a modern navigation app.

## Deploy to GitHub Pages (after permission to publish)

1. Create a repository, upload the contents of this folder to its root (including `.nojekyll`).
2. In repository Settings → Pages, select **Deploy from a branch**, select the main branch and root folder.
3. Save and wait for GitHub Pages to assign the site URL.

No backend-specific configuration is required. **Do not make the repository public until the applicable research data rights and release scope have been verified**: the generated app data include the precise site and network locations, source descriptions, and comments. No new license for the research dataset is asserted by this prototype.

## Research project provenance

The roads, source sections, sites and toparchies derive from research for **Travel and Mobility in Hellenistic and Early Roman Palestine (TRAMP)**, hosted by Jagiellonian University, Faculty of History, with principal investigator dr hab. Michał Wiktor Marciak, funded by the National Science Centre (Poland) under SONATA BIS 10, grant **2020/38/E/HS3/00031**. The project examines the period 332 BCE–70 CE. [Official NCN record](https://projekty.ncn.gov.pl/en/?projekt_id=491106).

The reconstruction is documented in Daniel Sobczyński's project notes (2021–2026), including historical cartography, CORONA and other satellite/aerial imagery, ASTER and SRTM least-cost modelling, archaeological settlement and historical textual evidence, non-invasive field verification, and the regional Connections documentation. The network was checked for continuity across Perea, Galilee, Samaria/Judea and Seacoast/Shephelah in February 2026. Individual site provenance is preserved in the records. The supplied project notes are not redistributed with this package.

Selected publications from the NCN project record:
- Marciak, Szypuła & Sobczyński (2023), [In search of ancient pre-Roman imperial roads: state of research and some methodological recommendations](https://doi.org/10.1007/s12520-023-01820-6).
- Marciak, Sobczyński, Abadi, Szypuła, Schwimmer & Čilová (2023), [In search of ancient pre-Roman Imperial roads: a case study of the application of remote sensing in road archaeology in the Southern Levant](https://doi.org/10.3390/rs15184545).

The atlas is a research prototype using the supplied project data. The grant's research provenance does not imply official endorsement of this software or grant a license to publish the data.

## Credits and third-party assets

- Road network, reconstruction source sections, toparchies and archaeological sites: supplied research GeoPackage, `PreromanPalestine.gpkg`. Attribution and formal research-data licence to be confirmed with the rights holders.
- Terrain: user-supplied SRTM_DEM.tif (analysis) and SRTM_HS.tif (display), with SHA-256 fingerprints in the generated metadata.
- Coast: derived from QGIS `world_map.gpkg`, derived from Natural Earth 1:10m v4.1.0, dissolved and clipped; Natural Earth data are public domain. The coastline is modern and generalized; inland lakes and historical shorelines are not reconstructed.
- Leaflet (BSD-2-Clause): vendored library and notice in `assets/vendor/leaflet/LICENSE.txt`.
- Mode speeds and slope-penalty model: Itiner-e documentation (https://www.itiner-e.org/documentation); the local implementation is independent.

## Validation

Automated tests reproduce six reference travel distances from Jerusalem (Jericho 24.270 km, Herodium 15.503 km, Sebaste 72.321 km, Beersheba 80.399 km, Sepphoris 144.718 km, Gaza 92.654 km), confirm reverse symmetry, reachability of all 39 centres, multiple virtual points on the same road segment, and no-path handling. File dependencies and JavaScript syntax checked. The release also verifies SRTM coverage, directional ascent and time-optimal routing, corridor search against an independent projected-distance calculation, CSV/GeoJSON export structure, and standalone HTML integrity. The v0.4 checks also verify the supplied hillshade provenance, profile chainage, agreement with elevation gains/losses, objective changes, reversal and fractional road endpoints. The v0.5 raster checks also verify independent display images, matching bounds, correct default opacity, valid alpha values, transition pixels and fully transparent rectangular edges. The raster composite was visually inspected; end-to-end live browser rendering was not available because no working local Chromium executable was installed in this runtime. The v0.6 tests also identify all 387 original source sections using real geometry, test nearest-section filtering and route chainage, and validate actual profile CSV data. An optional CPU canvas rendering test (`node tests/render-export.cjs /tmp`, with `@napi-rs/canvas` installed in the test environment) renders the actual map data and profile PNGs for visual inspection, but does not simulate browser click events. All render/export functions are browser-native and need no added dependency in the application. Review the application in a local browser before publication.

### v0.7 validation and release metadata

The new tests compare the multi-stop total with independently solved legs under every optimisation; exercise repeated traversals, partial graph edges, equal consecutive stops and profile chainage; verify versioned encoding and incompatible-link rejection; verify complete disjoint source partitions, combination totals and per-code non-exclusive coverage; and compare accessibility node travel times against independent fastest-journey calculations, including a synthetic partial-edge origin and clipped service area. Jerusalem on foot for 8 moving hours reaches **174.03 km of unique network**, with three reachable toparchies including Jerusalem (Gophna and Herodium). This is an analytical result under the supplied terrain model, not an archaeological claim.

Atlas version: **0.7.0**. Dataset snapshot: **TRAMP atlas snapshot 1**. See `data/release.json` for hashes and matching parameters, and `CITATION.cff` for a **provisional software citation**; the research data citation, authorship, permission and any restrictions on sensitive archaeological locations must be agreed with the project team before publication. No dataset copyright or license is assigned by the atlas.

