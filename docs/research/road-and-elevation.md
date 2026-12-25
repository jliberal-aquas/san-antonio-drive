# Road geometry and elevation: Redoma de San Antonio to Redoma de Rosalito

Retrieved 2026-12-22. Status words: **measured** (read or computed from a dataset), **estimated** (assumption), **not found**.
OSM = [OSM API map call](https://api.openstreetmap.org/api/0.6/map.json?bbox=-66.9705,10.3690,-66.9500,10.3795). Overpass API answered 406 to this client, so it was not used. Machine-readable data: `road-data.json` (same folder).
"Station" = metres along the eastbound at-grade road from the San Antonio ring.

## 1. Which ways form the avenue?

### Takeaway
A dual carriageway about 1,520 m long, named **Avenida Francisco Salias** in OSM. "Perimetral" is its common name: press and shop addresses use "Avenida Perimetral Francisco Salias".

### Cited Findings
Every way is `highway=tertiary`, `oneway=yes`, `ref=R-45`. `surface=asphalt` is on all except the overpass and Rosalito ways, which have no surface tag. All measured, from OSM; link pattern `https://www.openstreetmap.org/way/ID`.

| Direction | Order | Way | Name | Lanes | Length m |
|---|---|---|---|---|---|
| Eastbound (to Rosalito) | 1 | [204842441](https://www.openstreetmap.org/way/204842441) | Avenida Francisco Salias | 3 | 467 |
| | 2a overpass | [411452431](https://www.openstreetmap.org/way/411452431), [276432810](https://www.openstreetmap.org/way/276432810) (`bridge=yes`), [411452429](https://www.openstreetmap.org/way/411452429) | Elevado San Antonio | 1 (bridge only) | 41 + 295 + 16 |
| | 2b at grade | [411452424](https://www.openstreetmap.org/way/411452424), [1054393825](https://www.openstreetmap.org/way/1054393825) | unnamed | 2 | 211 + 140 |
| | 3 | [375239458](https://www.openstreetmap.org/way/375239458) | Avenida Francisco Salias | 2 | 703 |
| Westbound (to San Antonio) | 1 | [204842440](https://www.openstreetmap.org/way/204842440) | Avenida Francisco Salias | 2 | 705 |
| | 2a overpass | [411452428](https://www.openstreetmap.org/way/411452428), [276432809](https://www.openstreetmap.org/way/276432809) (`bridge=yes`), [411452427](https://www.openstreetmap.org/way/411452427) | Elevado San Antonio | no tag | 16 + 294 + 41 |
| | 2b at grade | [411452425](https://www.openstreetmap.org/way/411452425), [1054393826](https://www.openstreetmap.org/way/1054393826) | unnamed | 2 | 144 + 208 |
| | 3 | [375239449](https://www.openstreetmap.org/way/375239449) | Avenida Francisco Salias | 3 | 462 |

- Totals: eastbound 1,520 m; westbound 1,519 m, via overpass or at grade. Rings excluded. Computed from OSM nodes.
- Redoma de San Antonio: way [204842439](https://www.openstreetmap.org/way/204842439), 3 lanes, 132 m around.
- Redoma Rosalito: three ways, about 61 m around: [411452434](https://www.openstreetmap.org/way/411452434), [411452433](https://www.openstreetmap.org/way/411452433), [276432962](https://www.openstreetmap.org/way/276432962). Way 411452433 alone is only a 17 m arc.
- The name "Avenida Perimetral Francisco Salias" appears in [El Diario, 2023](https://eldiario.com/2023/07/17/cerraran-el-elevado-francisco-salias-por-remodelaciones/).

### Inferences
- The avenue ways were last edited in April-July 2022 (OSM timestamps) and most carry `fixme=local knowledge needed`. Check lane counts against photos.

### Gaps
- Road, lane, median and pavement widths: **not found** (no `width` tag on any of these ways). Must be estimated or measured.

## 2. The overpass

### Takeaway
It exists: **Elevado San Antonio**, two parallel one-way decks inside the stretch, over the Carretera Carrizal - San Diego junction. Plan position is measured. Its height is not published anywhere I could find.

### Cited Findings
All from OSM, measured:

| Deck | West end | East end | Bridge | With approaches |
|---|---|---|---|---|
| Eastbound 276432810 | 10.3742696, -66.9623241 | 10.3745950, -66.9596539 | 295 m | 351 m |
| Westbound 276432809 | 10.3743303, -66.9623321 | 10.3746574, -66.9596677 | 294 m | 351 m |

- It crosses ways [411452426](https://www.openstreetmap.org/way/411452426) and [411452445](https://www.openstreetmap.org/way/411452445) (Carretera Carrizal - San Diego) near 10.3745, -66.9608, and the U-turn "Retorno" [429958871](https://www.openstreetmap.org/way/429958871) near 10.3744, -66.9615.
- In 2023 the mayor announced a closure from 30 July for remodelling, about 90 days. Vehicles had become stuck there on 4 December 2021 and 7 March 2023. The article gives no height — [El Diario](https://eldiario.com/2023/07/17/cerraran-el-elevado-francisco-salias-por-remodelaciones/).

### Inferences
- `bridge=yes` probably includes the ramps, since 295 m is long for one junction. Where the ramps stop and the open span begins is not in the data.
- **Estimated placeholder only:** deck about 6 m above ground at the junction (assumed 4.5 m clearance + 1.5 m structure). This is my assumption, not a source.

### Gaps
- Clearance, deck height, deck width, pier layout, year built, and the result of the 2023 works: **not found**.
- The crossing road has `maxheight=3.90`, but the same value sits on kilometres of other local roads, so it is not evidence for this bridge.

## 3. Side streets, signals, crossings, bumps

### Takeaway
38 junction nodes: 31 lead out of the drivable area (candidates for a road block) and 7 are internal links. Two signal nodes. No speed bump is mapped.

### Cited Findings
All from OSM, measured. Side: N = westbound carriageway, S = eastbound.

| Station m | Lat, lon | Side | Joins |
|---|---|---|---|
| ring SA | 10.3745102, -66.9670331 | | 204842442, entry from Panamericana |
| ring SA | 10.3748435, -66.9668768 | | 276516574, exit ramp to Panamericana |
| ring SA | 10.3748639, -66.9670942 | | 411414334, Carretera Panamericana, exit |
| ring SA | 10.3747486, -66.9671868 | | 204843865, Carretera Panamericana, entry |
| ring SA | 10.3746451, -66.9671864 | | 1365289077, unnamed exit |
| 111 | 10.3744255, -66.9658988 | N | 382677846, car park |
| 187 | 10.3742418, -66.9652272 | S | 375239448, residential |
| 344 | 10.3741007, -66.9638023 | S | 306180126, Av. Principal de Los Castores |
| 448 | 10.3742743, -66.9628635 | N | 1231045676, residential |
| 487 | 10.3743237, -66.9625135 | N | 382677854, car park |
| 527 | 10.3742650, -66.9621447 | S | 306181089, Los Castores shops, entry |
| 581 | 10.3743202, -66.9616542 | S | 105690016, Los Castores shops, exit |
| 662 | 10.3744060, -66.9609180 | S | 411452445, Carretera Carrizal - San Diego |
| 668 | 10.3745440, -66.9608774 | N | 411452445, same road |
| 674 | 10.3745490, -66.9608242 | N | 341476705, 382677854, 411452426 |
| 678 | 10.3744236, -66.9607717 | S | 411452426, Carretera Carrizal - San Diego |
| 760 | 10.3745088, -66.9600314 | S | 288249671, residential |
| 789 | 10.3746693, -66.9597822 | N | 525874548, service |
| 867 | 10.3746768, -66.9590714 | S | 525928371, service |
| 959 | 10.3749017, -66.9582625 | N | 525928369, service |
| 1006 | 10.3749008, -66.9578259 | S | 525910978, living street |
| 1030 | 10.3750461, -66.9576428 | N | 104627932, Calle Venezuela |
| 1047 | 10.3750121, -66.9574682 | S | 520636312, Calle Principal La Anunciación |
| 1077 | 10.3751284, -66.9572167 | S | 288249668, residential |
| 1164 | 10.3754734, -66.9564961 | N | 988098687, service |
| 1174 | 10.3754866, -66.9564153 | N | 988098688, service |
| 1262 | 10.3758341, -66.9556966 | N | 105233179, residential |
| 1366 | 10.3755650, -66.9547699 | N | 105242315, Calle Casimiro Monroy |
| 1515 | 10.3745648, -66.9538540 | S | 105690024, residential |
| ring R | 10.3745287, -66.9536577 | | 963050305, Calle Bolívar |
| ring R | 10.3745006, -66.9536958 | | 276433000, service |

- The 7 internal nodes (median links, Retorno, junction links) are in the JSON with `internal_link: true`. Keep them open.
- Way 330364026 leaves at station 617 as an internal link, but it feeds 411452443, which leaves towards the south (10.3740969, -66.9607440). Block that branch and the south ends of 411452426/411452445 near 10.3741, -66.9609.
- Traffic signals: nodes 2148164183 (10.3741007, -66.9638023) and 3786248189 (10.3741812, -66.9638198), both at Los Castores. Two signals at the Los Castores exit were also reported in [Diario La Región, 2013](https://diariolaregion.net/2013/08/16/los-salias-cuenta-con-semaforos-inteligentes).
- Pedestrian crossings: only two, both about 10 m outside the San Antonio ring on the Panamericana links (nodes 2148175868, 4130879837). None on the avenue.

### Inferences
- "OPS" in the user's request may be the local place, not a texture type. OSM has Centro Comercial OPS, Supermercado OPS and Torres 1-2 of OPS near station 1,200-1,300. Worth asking.

### Gaps
- Speed bumps: **not found** in OSM or press. That does not prove there are none. The user should supply positions.
- Signals, crossings and gates may be under-mapped in OSM.

## 4. Elevation

### Takeaway
The road dips from about 1,387 m at the San Antonio ring to about 1,369 m near station 550, then climbs to about 1,391-1,396 m at Rosalito. The shape is usable; exact heights are not, because these are 30 m surface models that include roofs and trees.

### Cited Findings
Copernicus = bilinear value from the [GLO-30 tile](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N10_00_W067_00_DEM/Copernicus_DSM_COG_10_N10_00_W067_00_DEM.tif) (EGM2008). SRTM from [Open Topo Data](https://api.opentopodata.org/v1/srtm30m?locations=10.374700,-66.966982) (EGM1996). Measured surface, metres. The JSON has all 32 stations at 50 m, with the 3x3-cell minimum and maximum.

| Point | Copernicus | SRTM |
|---|---|---|
| Redoma San Antonio, centre | 1385.4 | 1390 |
| 0 m | 1387.3 | 1389 |
| 100 | 1385.1 | 1390 |
| 200 | 1383.3 | 1386 |
| 300 | 1379.0 | 1387 |
| 400 | 1371.8 | 1381 |
| 500 | 1369.6 | 1375 |
| 600 | 1370.3 | 1376 |
| 700 | 1372.5 | 1375 |
| 800 | 1374.4 | 1381 |
| 900 | 1374.4 | 1388 |
| 1000 | 1376.9 | 1387 |
| 1100 | 1380.8 | 1393 |
| 1200 | 1386.9 | 1399 |
| 1300 | 1383.9 | 1393 |
| 1400 | 1391.4 | 1408 |
| 1500 | 1395.7 | 1397 |
| Redoma Rosalito, centre | 1390.0 | 1395 |
| Overpass eastbound: west / middle / east | 1369.6 / 1371.7 / 1373.9 | 1374 / 1376 / 1380 |
| Overpass westbound: west / middle / east | 1370.1 / 1372.0 / 1372.8 | 1373 / 1376 / 1379 |

- **The overpass rows are not deck heights.** A 30 m cell mixes deck, side lanes and roofs. No open DEM here can resolve the deck.

| DEM | Grid | Stated vertical error | Licence |
|---|---|---|---|
| Copernicus GLO-30 | 30 m, surface model | [<4 m absolute; <2 m relative on slopes up to 20%, 90%](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) | Free, notice required |
| SRTM 1 arc-second | 30 m | [16 m at 90% (mission spec)](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-srtm-mission-summary) | Open distribution, citation requested |
| ALOS AW3D30 | 30 m | [5 m, 1 sigma](https://wiki.openstreetmap.org/wiki/AW3D30) | [Free, including commercial, under JAXA terms](https://www.eorc.jaxa.jp/ALOS/en/dataset/aw3d30/) |

SRTM and AW3D30 rows come from search extracts of those pages, not a full read; the JAXA site was down.

### Inferences
- SRTM reads 7.6 m higher than Copernicus on average (range 1.3 to 18.5 m over 32 stations). Part of this is roofs, trees and different geoids, so neither is ground truth.
- Recommended: Copernicus as base, smoothed along the road. Near stations 1,100-1,521 the 3x3 cells differ by up to 26 m (towers and slopes), so bumps there, such as the 1,200 m peak, may be false.

### Gaps
- Surveyed road levels and any DEM finer than 30 m: **not found**. AW3D30 values were not sampled.

## 5. Buildings within 80 m

### Takeaway
52 footprints; 0 have `height`; 23 have `building:levels`; 29 have neither.

### Cited Findings
- Counted from OSM: `building=*` ways whose outline comes within 80 m of any carriageway, the overpass or the San Antonio ring. Measured.
- Examples of levels: Torres 1 and 2 of OPS 20, Edificio Alfredo 16, Bosmat 14, Inon 14, Oficentro El Picacho 10, Centro Comercial Los Altos 4 — OSM.

### Inferences
- Heights from levels at about 3 m per floor would be **estimated**.

### Gaps
- 29 buildings need photos. Buildings missing from OSM cannot be counted from OSM.

## 6. Licences and Google terms

### Takeaway
OSM + Copernicus can be used with visible credits. Google Maps, Google elevation and Street View cannot be the source of the 3D world.

### Cited Findings
- OSM: credit OpenStreetMap, state the ODbL, and share altered databases under the same licence — [OSM copyright](https://www.openstreetmap.org/copyright). Games may put the credit on the splash screen, menu, credits or in play — [OSMF guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines).
- Copernicus notice for adapted data, required text: "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved" — [Copernicus](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). A liability disclaimer must be added too — [wording](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_DEM_GLO30_2024_1).
- Google Maps Platform terms (modified 26 August 2026), section 3.2.3: (a) bans scraping and (c) bans creating content from Google Maps Content. Its examples include tracing roads and building outlines, 3D models from 45° imagery, and terrain models from Elevation API values — [terms](https://cloud.google.com/maps-platform/terms).
- Google's geo guidelines bar "digitizing or tracing information from the imagery" of Street View, and bar rebuilding 3D models from Google Earth output — [Google](https://about.google/brand-resource-center/products-and-services/geo-guidelines/).
- Consumer Maps terms (modified 27 January 2026) bar bulk downloads and building new products on Maps — [terms](https://www.google.com/help/terms_maps/).

### Inferences
- `road-data.json` is likely an ODbL derived database; the rendered game is likely a "Produced Work" that needs credit only. Not legal advice.
- The user's request for heights and textures taken from Google Maps conflicts with these terms. Own photos, or openly licensed ones, avoid it.

### Gaps
- The Google pages were read through a summarising tool; check the live wording before any legal decision.
