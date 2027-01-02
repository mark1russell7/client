# @procedures/geo

[![npm](https://img.shields.io/npm/v/@procedures/geo?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/geo)

Map procedures. They give the coordinates of an address (OpenStreetMap Nominatim) and the time and the distance of a drive (OSRM). They also give the map data of a box as GeoJSON (OpenStreetMap, ArcGIS layers and OGC API Features collections). The package also has a procedure for each function of [`@mark1russell7/geo`](https://github.com/mark1russell7/geo): distances, bearings, boxes, polygons, buffers and geohashes.

## Install

```bash
pnpm add @procedures/geo @procedures/client
```

A host registers the procedures with `createRegistry(geoModule)`, or with `import "@procedures/geo/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Procedure | Effects | What it does |
| --- | --- | --- |
| `geo.geocode` | reads `network` | Finds the coordinates of an address or a place name. |
| `geo.route` | reads `network` | Gives the kilometres and the minutes of a drive between two points. With `line`, it also gives the points of the route. |
| `geo.osmFeatures` | reads `network` | Gives the features of OpenStreetMap in a box, as GeoJSON. |
| `geo.arcgisFeatures` | reads `network` | Gives the features of an ArcGIS layer in a box, as GeoJSON. |
| `geo.ogcFeatures` | reads `network` | Gives the items of an OGC API Features collection in a box, as GeoJSON. |
| `geo.elevation` | reads `network` | Gives the elevation in metres at points of the United States, from the USGS 3D Elevation Program. |
| `geo.soilAtPoint` | reads `network` | Gives the soil at a point, from USDA Soil Data Access (SSURGO): the septic rating, the slope, the drainage and the hydric rating of each major component. |
| `geo.addressPoint` | reads `network` | Gives the point of a street address of the United States on its address range, from the Census Geocoder. The point is on the street line, near the road, not in the lot. |
| `geo.solarAtPoint` | reads `network` | Gives the monthly solar irradiation at a point from PVGIS: on a horizontal plane, on the optimal plane and on a plane at an angle. |
| `geo.weatherAlerts` | reads `network` | Gives the active alerts of the US National Weather Service at a point. |
| `geo.earthquakes` | reads `network` | Gives the earthquakes around a point from the U.S. Geological Survey, newest first. |
| `geo.archivedAlerts` | reads `network` | Gives the archived public alerts of FEMA IPAWS whose area has a point, newest first. |
| `geo.places` | reads `network` | Gives the places of a kind or a brand within a radius of a point, nearest first, from OpenStreetMap: name, brand, address, opening hours and distance. |
| `geo.table` | reads `network` | Gives the drive time and the distance between each pair of points in one request, from the OSRM table service. |
| `geo.trip` | reads `network` | Gives the order of the points that makes the shortest drive from the first point, from the OSRM trip service: a round trip, or a trip to a fixed end. |
| `geo.distance` | none | Gives the great-circle distance between two points, in kilometres. It is deprecated: use `geo.distanceKm`. |
| `geo.geohash` | none | Gives the geohash of a point and the cell of that geohash. |
| `geo.parseLatLon` | none | Reads a point `{ lat, lon }` from a value of any shape. |
| `geo.parseGeometry` | none | Examines a value against the rules of a GeoJSON geometry. |
| `geo.parseGeoJson` | none | Examines a value against RFC 7946 (GeoJSON). |
| `geo.lineReference` | none | Puts a line on a plane one time, and answers many queries of that line. |
| 77 generated procedures | none | Each one calls one function of `@mark1russell7/geo`, for example `geo.distanceKm`, `geo.destinationKm` and `geo.bboxOfPoints`. |
| 15 generated procedures of other entries | none | `geo.admin1.*` finds a state or a province. `geo.fips.*` converts the country codes of FIPS 10-4. `geo.projection.*` converts a point to a State Plane zone and back. `geo.shapefile.*` reads the bytes of a shapefile. |

## Example

```ts
const { found, result } = await client.exec(["geo", "geocode"], {
  query: "Brandenburger Tor, Berlin",
  userAgent: "my-app/1.0 (me@example.org)",
});
```

## The generated procedures

The package has 77 procedures in the namespace `geo` that come from the types of `@mark1russell7/geo`. It also has 15 procedures from the entries `/admin1`, `/fips`, `/projection` and `/shapefile`. Each one calls one function of the library with JSON inputs and a JSON output. Each one has no effects: it reads nothing and writes nothing.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- A point is `{ lat, lon }` in degrees, for example `{ "lat": 42.3601, "lon": -71.0589 }`.
- A function that gives a function is one procedure with the inputs of the two calls. For example, `geo.pointLocator` takes `polygon` and `point`, and `geo.regionSimplifier` takes `regions`, `radiusKm` and `toleranceKm`.

`geoManifest`, `geoAdmin1Manifest`, `geoFipsManifest`, `geoProjectionManifest` and `geoShapefileManifest` give the names, the schemas and the effects of each generated procedure. `geoHomeProcedures` gives the procedures. `geoModule` and `createGeoModule()` have them.

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { geoModule } from "@procedures/geo";

const registry = createRegistry(geoModule);
const output = await invokePath(["geo", "destinationKm"], { from: { lat: 42.3601, lon: -71.0589 }, bearingDegrees: 225, distance: 300 }, { registry });
const point = await outputValue(output);
```

## The functions with no procedure

11 functions of the library have no generated procedure. The manifests give each with its reason:

| Functions | Reason | The cause |
| --- | --- | --- |
| `geohash` | `overlay` | The hand-written procedure `geo.geohash` has this name. It also gives the cell of the hash. |
| `parseGeoJson`, `parseGeometry`, `parseLatLon` | `overlay` | The hand-written procedure of the same name gives the `GeoError` as a record. |
| `lineReference` | `overlay` | The hand-written procedure `geo.lineReference` takes the queries of one line. |
| `simplifyRegionsSteps` | `output-not-json` | The result is a `Generator`. `geo.simplifyRegions` gives the same regions. |
| `azimuthalEquidistant`, `conformalProjection`, `lambertConformalConic`, `statePlaneProjection`, `transverseMercator` | `output-not-json` | The result is a projection, an object with methods. `geo.projection.toStatePlane` and `geo.projection.fromStatePlane` take a zone as data. |

## Parse a value, and query a line

A `geo.parse*` procedure takes `{ value }`. It gives `{ "tag": "ok", "value": ... }`, or `{ "tag": "err", "error": { name, code, path, message } }`.

`geo.lineReference` takes `line`, `nearestTo` (points) and `pointsAt` (`{ alongMeters, offsetMeters }`). It gives `lengthMeters`, `nearest` and `points`. It uses the default plane of the library.

## Update the manifest

After an update of `@mark1russell7/geo`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package geo
```

The command writes `src/manifest.ts` and the files of `src/manifests`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry with an item id in `wraps.unwrapped.json`.

The wrap is pure: its `wrap.json` has `"pure": true`. So the check also examines the effects of the generated procedures, the browser entries and the program `point-at-the-median-distance` of `wraps.programs.json`. The hand-written procedures `geo.geocode`, `geo.route`, `geo.osmFeatures`, `geo.arcgisFeatures`, `geo.ogcFeatures`, `geo.soilAtPoint`, `geo.addressPoint`, `geo.solarAtPoint`, `geo.weatherAlerts`, `geo.earthquakes`, `geo.places`, `geo.table` and `geo.trip` read the network. They are not in the manifest, so the gate does not examine them.

## Distance and geohash

The procedures `geo.distance` and `geo.geohash` use [`@mark1russell7/geo`](https://github.com/mark1russell7/geo). They use no network. For the plain functions, import that package:

```ts
import { decodeGeohash, distanceKm, geohash } from "@mark1russell7/geo";
import { EARTH_RADIUS_KM } from "@procedures/geo";

distanceKm({ lat: 48.8584, lon: 2.2945 }, { lat: 52.5163, lon: 13.3777 }, EARTH_RADIUS_KM); // 879.0864603595937
geohash({ lat: 48.8584, lon: 2.2945 }); // "u09tunq"
decodeGeohash("u09tunq"); // { south, west, north, east, center }
```

- `geo.distance` uses the haversine formula on a sphere with the mean radius of the Earth (`EARTH_RADIUS_KM`, 6371 km). It does not round the result. A road is longer than this distance.
- `geo.distance` is deprecated, and it goes at a later MINOR of the client group. `geo.distanceKm` with `radiusKm: 6371` gives the same value. Its default radius is 6371.0088 km.
- `geo.geohash` gives `precision` characters (1 to 12, default 7) and the cell of the geohash. The first bit is the longitude. A coordinate on the middle of a range goes to the upper half.
- The procedures refuse a point off the map and a precision out of range.
- This package also has `greatCircleKm`, `geohash`, `decodeGeohash`, `GeohashCell` and the geohash constants. They are deprecated, and they go at the next MINOR of the client group. Until then, they keep their old checks.

## The map data of a box

Three procedures give the features of a box as a GeoJSON feature collection (RFC 7946), in WGS84 longitude and latitude. A printed map or a map on a screen draws them.

```ts
const shelters = await client.exec(["geo", "osmFeatures"], {
  bbox: { west: 10.0, south: 50.0, east: 10.05, north: 50.03 },
  selectors: [{ key: "amenity", values: ["shelter"] }, { key: "emergency", values: ["assembly_point"] }],
  userAgent: "my-app/1.0 (me@example.org)",
});

const zones = await client.exec(["geo", "arcgisFeatures"], {
  layerUrl: "https://gis.example.org/arcgis/rest/services/Zones/FeatureServer/0",
  bbox: { west: 10.0, south: 50.0, east: 10.05, north: 50.03 },
  userAgent: "my-app/1.0 (me@example.org)",
});

const springs = await client.exec(["geo", "ogcFeatures"], {
  itemsUrl: "https://ogc.example.org/collections/springs/items",
  bbox: { west: -97.4, south: 38.8, east: -97.3, north: 38.9 },
  params: { site_type: "spring" },
  userAgent: "my-app/1.0 (me@example.org)",
});
```

`geo.osmFeatures` sends one query to an Overpass server:

- Each selector has a tag key, its values (each value when absent) and the kinds of elements (each kind when absent).
- A node gives a point. A way gives a line, or a polygon when it is a closed area.
- `isOsmArea` decides if a closed way is an area. It uses `area=yes`, `area=no`, and the rules of the OpenStreetMap wiki in `OSM_AREA_RULES`.
- A multipolygon or a boundary relation gives a polygon or a multipolygon. Another relation gives the lines of its ways.
- Each element with no geometry goes to `skipped`, with its reason. An incomplete feature is also in `skipped`.
- The output has `attribution`, the copyright text of the data. A map of the data must show it. `dataAt` is the time of the data of the server.
- A runtime error of the server (for example a time-out) is an error, not a part of the data.

`geo.arcgisFeatures` asks a layer of an ArcGIS map service for the features that intersect the box:

- `where` and `outFields` select the features and their fields.
- The procedure asks for the pages in sequence, until the last page or `maxFeatures` (default 10000). `truncated` tells if the limit stopped the pages.
- An error of the layer, for example a bad condition or a token that it needs, is an error.
- A feature with a geometry that is not valid goes to `skipped`, with its id and the reason. The other features stay in the collection. `geo.ogcFeatures` does the same.

`geo.ogcFeatures` asks a collection of an OGC API Features server for the items in the box:

- `itemsUrl` is the URL of the items of the collection: `…/collections/<id>/items`. It can have query parameters, for example a key.
- `params` holds the other query parameters, for example a filter on a property. `filter` holds a CQL2 filter (Part 3), and `filterLang` its language.
- `datetime` selects a time or an interval. `properties` selects the properties of each feature.
- The procedure asks for the first page. Then it follows the `next` link of each page, until the last page or `maxFeatures` (default 10000).
- A `next` link to another origin is an error. A page with no feature and a `next` link stops the pages, and `truncated` is `true`.
- An exception of the server, for example a bad parameter, is an error.

A box that crosses the antimeridian has its `west` more than its `east`. For ArcGIS and Overpass, it gives two queries. An OGC API Features server gets the box as one box, as the standard permits.

`geo.soilAtPoint` asks USDA Soil Data Access for the major components of the map unit at a point:

```ts
const soil = await client.exec(["geo", "soilAtPoint"], { lat: 44.9, lon: -69.2, userAgent: "my-app/1.0 (me@example.org)" });
// soil.components[0].septic: "Very limited", soil.attribution: the citation of SSURGO
```

- The service takes its SQL query only in the body of a POST. The query only reads, and the point goes into it only as two numbers.
- The request goes only to the endpoint of Soil Data Access (`SOIL_DATA_ACCESS_URL`). The input has no `baseUrl`.
- The transport of this package sends a POST only for a request that tells that it only reads. The other procedures send no POST.
- A `fetch` of `createHostFetch()` sends no POST by default. A host that gives `geo.soilAtPoint` names the host in the option `readOnlyPost`:

```ts
createGeoModule({ fetch: createHostFetch({ readOnlyPost: ["sdmdataaccess.sc.egov.usda.gov"] }) });
```

`geo.addressPoint` asks the Census Geocoder for the point of a street address of the United States:

```ts
const found = await client.exec(["geo", "addressPoint"], { street: "12 Main St", city: "Sometown", state: "VT", userAgent: "my-app/1.0 (me@example.org)" });
// found.matches[0]: { lat, lon, matchedAddress, side, tigerLineId }, found.attribution: the citation of the geocoder
```

- The geocoder finds the address range of the street line that holds the number, and gives a point on that range. So the point is near the road, not in the lot.
- An empty list of matches tells that no range holds the address. The input needs the city or the ZIP code.
- The request is one GET, at the pace of the host. The address goes to the Census Bureau: send only an address that you can share.
- The geocoder can match a similar street name in another town. `censusMatchesInZip(matches, zip)` keeps only the matches in the ZIP code of the input.
- The current ranges do not hold some addresses. When they give no match, try the ranges of the 2020 Census: give `CENSUS_BENCHMARK_2020` to `censusAddressExchange`.

- An empty list of components tells that the survey has no map unit at the point.
- SSURGO is a work of the US government, in the public domain. The output has its citation in `attribution`.

`geo.solarAtPoint` asks PVGIS for the monthly solar irradiation at a point, in kWh/m²:

```ts
const solar = await client.exec(["geo", "solarAtPoint"], { lat: 39.05, lon: -95.68, angle: 30, userAgent: "my-app/1.0 (me@example.org)" });
// solar.means[0]: { month: 1, horizontal, optimal, plane }, solar.yearly.optimal: the total of a year on the optimal plane
```

- PVGIS is the Photovoltaic Geographical Information System of the Joint Research Centre of the European Commission. The request goes to its tool `MRcalc`.
- The output has one row for each month of each year: the irradiation on a horizontal plane and on the plane at the optimal angle.
- With `angle`, each row also has the irradiation on a plane at that slope. `MRcalc` always turns this plane to the south (azimuth 0): it ignores an azimuth input.
- `means` has the mean of each month over the years. `yearly` is the sum of the 12 means. The values are rounded to 0.01.
- The default database is `PVGIS-NSRDB`. It covers the Americas from 60°N to 20°S.
- Only version 5.2 of the API has `PVGIS-NSRDB`, so version 5.2 is the default.
- `version: "5.3"` takes `PVGIS-ERA5` or `PVGIS-SARAH3`. Version 5.2 also takes `PVGIS-ERA5`. The procedure refuses another pair before the request.
- The request is one GET to `re.jrc.ec.europa.eu`, at the pace of the host. The point goes into the URL only as two numbers.
- PVGIS documents this API for scripts, with a limit of 30 calls each second for each address. The pace of this package keeps far below it.
- The data is © European Union, under the reuse policy of the Commission (CC BY 4.0). The output has the citation and the changes in `attribution`.

`geo.weatherAlerts`, `geo.earthquakes` and `geo.archivedAlerts` give the hazards at a point. No service takes a key:

```ts
const userAgent = "my-app/1.0 (me@example.org)";
const { alerts } = await client.exec(["geo", "weatherAlerts"], { lat: 39.05, lon: -95.68, userAgent });
const { earthquakes } = await client.exec(["geo", "earthquakes"], { lat: 39.05, lon: -95.68, radiusKm: 300, userAgent });
const past = await client.exec(["geo", "archivedAlerts"], { lat: 39.05, lon: -95.68, since: "2026-05-01T00:00:00Z", userAgent });
```

- The National Weather Service has alerts only for the United States and its waters and territories.
- The point of `geo.weatherAlerts` goes to the service with at most 4 decimals.
- An alert can be a test or an exercise. Its `status` tells the kind.
- With no `since`, `geo.earthquakes` gives the events of the last 30 days, at least magnitude 2.5, within 500 km.
- `limitReached` is true when the answer has as many events as `limit` (default 50).
- `geo.archivedAlerts` reads the OpenFEMA dataset `IpawsArchivedAlerts`: each message of the Integrated Public Alert and Warning System (IPAWS) since 2012.
- The archive gets a message 24 hours after its sent time, so it is a history and not a live feed.
- The point finds only an alert with a polygon or a circle. An alert that names its area only by codes has no shape.
- FEMA does not examine the content of the messages. The service takes at most 100 requests in 5 minutes from one address.
- Each request and each check of an answer is an `api-operation/1` document (`NWS_ALERTS_OPERATION`, `USGS_EARTHQUAKES_OPERATION`, `IPAWS_ARCHIVE_OPERATION`).
- Do not use these procedures as your only warning of a danger.

`geo.table` gives the drive time and the distance between each pair of points, in one request to the OSRM table service:

```ts
const stops = [{ lat: 52.5163, lon: 13.3777 }, { lat: 52.5219, lon: 13.41320 }, { lat: 52.5096, lon: 13.3759 }];
const table = await client.exec(["geo", "table"], { points: stops, userAgent: "my-app/1.0 (me@example.org)" });
// table.seconds[0][1]: the drive from stop 0 to stop 1, in seconds. null: no route
```

- Row i is the drive from point i, and column j is the drive to point j. A drive is not always the same in the two directions.
- `snapped` gives the point on the road of each input point, and its distance from the input point. A large distance tells that a point is far from each road.
- The matrix is the input of a solver of the order of stops with time windows.

`geo.trip` gives the order of the points that makes the shortest drive. The first point is the start:

```ts
const trip = await client.exec(["geo", "trip"], { points: stops, userAgent: "my-app/1.0 (me@example.org)" });
// trip.order: [0, 2, 1], the input indexes in the order of the trip; trip.legs: the drive of each leg
```

- The default is a round trip: the trip ends at its start. `roundtrip: false` with `fixedEnd: true` ends the trip at the last point. OSRM supports no other ends, so the procedure refuses them before the request.
- OSRM finds the order with a heuristic: the order is good, but not always the best. The trip has no time windows: for the opening hours of each stop, give the matrix of `geo.table` to a solver with windows.
- When a point has no route to the others, OSRM gives more than one trip. The procedure then fails with that reason.

The two procedures send one GET to OSRM, at the pace of the host. The default server is the public demonstration server of OSRM (`router.project-osrm.org`). Its policy asks for a User-Agent that names the application, and at most one request each second. It serves only the profile `driving`. For heavy use, give the `baseUrl` of your own OSRM. The road data is © OpenStreetMap contributors (ODbL): the output has the text in `attribution`.

`geo.places` gives the places of a kind or a brand within a radius of a point, nearest first, from OpenStreetMap:

```ts
const shops = await client.exec(["geo", "places"], {
  center: { lat: 52.5163, lon: 13.3777 },
  radiusKm: 10,
  selectors: [{ key: "brand", values: ["Pandora"] }, { key: "shop", values: ["jewelry"] }],
  userAgent: "my-app/1.0 (me@example.org)",
});
// shops.places[0]: { id, name, brand, kind: "shop=jewelry", point, km, address: { text }, openingHours, phone, website, tags }
```

- It sends one Overpass query, for the box of the circle, at the pace of the host. Then it keeps the places in the circle. The radius is at most 50 km.
- A building or an area gives the center of its box as its point. Its distance is to its outline, so it is 0 when the center is in it.
- `openingHours` is the `opening_hours` tag as the map has it, not parsed. OpenStreetMap often has no hours, or old hours: examine the hours of the store before a trip.
- The default limit is 50 places. `truncated` tells that more places were in the circle.
- The data is © OpenStreetMap contributors (ODbL): the output has the text in `attribution`.

## The point of an address, with no geocoder

`locateAddress` finds the point of a street address in the features of `geo.osmFeatures`. It is a pure function. The address does not go to a server, because the request asks only for the data of a box.

```ts
import { locateAddress, parseStreetAddress, townBox } from "@procedures/geo";

const box = townBox(boundaries.collection.features, { name: "Exampleton", postcode: "00001" });
// Then fetch the elements with the tag addr:housenumber and the ways with the tag highway in the box.
const address = parseStreetAddress("24 Elm Street");
const found = address && locateAddress({ address, addresses: numbers.collection.features, streets: roads.collection.features });
```

- `parseStreetAddress` reads a house number with a hyphen, as `79-01` in Queens. With the option `numberWords`, "One Main Plaza" gives the number `1`.
- `normalizeStreet` writes each street name in one form, so "St. Mark's Avenue" and "Saint Marks Ave" are equal. A letter that is the name of a street stays a letter, so "E Street" and "East Street" are different.
- `STREET_WORDS` is the table of the street words of the United States: the street types and the directions of [Publication 28](https://pe.usps.com/text/pub28/welcome.htm) of the postal service. It also has the ordinal numbers to 20. A caller gives a different table for a different country.
- On a street with the numbers of Queens, the value of a number has the block and the house. Thus `79-01`, `79-40` and `81-01` have three places. On other streets, `5-7` is a range, and its value is 5.
- `townBox` gives the box of the administrative boundaries with the name of a town, and the areas with its postal code.
- An element with the street and the number gives the point. The result has the kind `match`, the ids of the elements, and their spread in metres.
- Else the result has the kind `interpolation`. The function joins the ways of the street with `joinLines` of `@mark1russell7/geo`, and uses the line with the most known numbers.
- A lower and a higher number of the same parity give the distance along the line. Else a straight-line fit of the known numbers gives it, with `leastSquares` of `@mark1russell7/rigor-statistics`.
- The known numbers of the same parity give the side of the street and the distance from the line.
- `errorMeters` is the error of the method on the data. The function removes each known element in turn and finds its point from the other elements. The value has the median and the largest error.
- With no number, no street line or fewer than 2 known numbers, the result has the kind `none` and its reason.

### The pace of the requests

Each procedure that uses the network sends its requests through `polite-crawler/api`, also `geo.geocode` and `geo.route`:

- The pace keeps one request in progress for each host, and a rest of at least one second between two requests.
- A 429, 502, 503 or 504 parks the host for its `Retry-After`, or for a backoff. A 401 or a 403 stops the host for one hour.
- After a 429, 502, 503 or 504, the procedure sends the request again when the park ends. It sends a request at most `DEFAULT_ATTEMPTS` (3) times.
- `geoPace()` gives the pace of the process. Give your own pace to `createGeoModule({ pace })` to share it with your other API clients.
- `createGeoPace(clock)` makes a pace on a clock. The default is the real clock. A test gives a test clock.
- A request that the host policy refuses takes no turn of the pace. Before the pace, `geoSend` starts `check` of the fetch, if the fetch has it. The fetch of `createHostFetch()` has it.
- `geocode` and `drivingRoute` are functions that send at once, with no pace. A caller of them keeps the rest of one second.
- The pure parts have no network: `nominatimSearchUrl`, `nominatimFirst`, `osrmRouteUrl`, `osrmRouteResult`, `overpassQuery`, `overpassExchange`, `osmFeatures`, `arcgisExchange`, `arcgisPage`, `ogcItemsUrl`, `ogcExchange`, `ogcPage` and `bboxParts`.

The public Overpass servers ask for moderate use and a `User-Agent` that names your application, so `userAgent` is necessary. Give `baseUrl` to use your own Overpass server.

## The point of a ZIP code, with no request that names it

`zipCenter` gives an approximate point for a US ZIP code. The point is the internal point of its ZIP Code Tabulation Area (ZCTA). The data comes from the national ZCTA file of the Census Gazetteer. The caller downloads the whole file one time, so no request names the ZIP code.

```ts
import { readZipEntries } from "@mark1russell7/files/archive";
import { parseZctaGazetteer, zctaGazetteerUrl, zctaIndex, zipCenter } from "@procedures/geo";

const bytes = new Uint8Array(await (await fetch(zctaGazetteerUrl(2024))).arrayBuffer());
const read = readZipEntries(bytes);
const entry = read.ok ? read.entries.find((file) => file.name.endsWith(".txt")) : undefined;
const index = zctaIndex(parseZctaGazetteer(new TextDecoder().decode(entry?.bytes)));
const point = zipCenter("00001-0002", index);
```

- `zctaGazetteerUrl` gives the URL of the file of a year, from 2012. The file is a ZIP archive of approximately 1 MB with one text file.
- This package does not unzip the file. The caller unzips it, for example with `readZipEntries` of `@mark1russell7/files/archive` on Node.
- `parseZctaGazetteer` reads the text. It finds the columns `GEOID`, `ALAND`, `INTPTLAT` and `INTPTLONG` by name, and ignores the spaces around each value.
- A text without these columns gives an error. A row with a bad value gives an error with its line number.
- Each record has the 5 digits of the ZCTA, its internal point, and its land area in square metres.
- `zip5` gives the 5 digits of `12345` and `12345-6789`. `zipCenter` accepts the two forms.
- A ZIP code with no ZCTA gives `undefined`. A ZIP code of post office boxes only often has no ZCTA.
- The internal point is in the area, but it is not the center of the population. Its error can be some kilometres in a large rural area.
- The files are public domain. `ZCTA_GAZETTEER_ATTRIBUTION` names the source.

## The elevation at a point

`geo.elevation` gives the elevation at 1 to 1000 points of the United States, from the 3D Elevation Program (3DEP) of the USGS:

```ts
const { points, attribution } = await client.exec(["geo", "elevation"], {
  points: [{ lat: 44.2706, lon: -71.3033 }],
  userAgent: "my-app/1.0 (me@example.org)",
});
// points[0].meters: approximately 1912, above the datum NAVD88
```

- Each 100 points are one GET, at the pace of the host. The requests go only to the service of 3DEP.
- A point with no data has `meters: null`, for example a point that is not in the United States.
- `interpolation` is `bilinear` by default. With `nearest`, the value is the value of the nearest cell.
- `imageSamplesExchange` and `imageSamples` are the pure parts. They also read a different ArcGIS image service, with the option `serviceUrl`.
- The data is public domain. `ELEVATION_ATTRIBUTION` names the source.

## The people of a county and of a forecast zone

The functions of `population.ts` give the people of each US county, and of each public forecast zone of the National Weather Service (NWS). A forecast zone is the area of a warning. So a rate of harm for each event over a zone becomes a rate for each person. The caller downloads the public files one time. No request names a place.

```ts
import { countyEstimatesUrl, parseCountyEstimates, parseZoneCounty, zoneCountyUrl, zonePeople } from "@procedures/geo";

const latin1 = async (url: string) => new TextDecoder("latin1").decode(await (await fetch(url)).arrayBuffer());
const counties = parseCountyEstimates(await latin1(countyEstimatesUrl(2025)));
const zones = zonePeople(parseZoneCounty(await (await fetch(zoneCountyUrl())).text()), counties);
const zone = zones.get("NM201"); // { read: true, low, value, high, year, counties, method: "equal-split", sources }
```

- `countyEstimatesUrl` gives the county totals of the Census Population Estimates for a vintage from 2021 to 2029. The file is CSV in Latin-1, approximately 2 MB.
- `parseCountyEstimates` reads the county rows. The default year is the last estimate of the file.
- `zoneCountyUrl` gives the zone-county correlation file of the NWS. `ZONE_COUNTY_FILE` is the name of the current file. The NWS replaces it a few times each year.
- `zonePeople` gives the people of each zone as an interval. `low` is the people of the counties that touch only this zone. `high` is the people of all the counties that the zone touches.
- `value` splits the people of each county into equal parts, one for each zone of the county. This split is an estimate. The people of a county are not spread equally over its zones.
- Give all the rows of the zone-county file. For the zones of one alert, use the option `zones`: `zonePeople(rows, counties, { zones: ["NM201"] })`.
- A row of `parseZoneCounty` has the count of the zones of its county in the file. So a part of these rows gives the same split.
- The field `absentCounties` of a zone is the count of its counties that the rows do not have. With it, the three numbers can be too low.
- With a text that is not complete, `low` and `value` can be too high. The field `unnamed` of a zone is the sign: it names the counties of the state that no row names.
- A zone with a county that has no row gives a no read with the missing FIPS codes.
- `ugcPeople` gives the same values by the UGC codes of the NWS alerts: `NMZ201` for a zone. A county, for example `NMC031`, has its exact count. A county with no row gives a no read.
- `peopleOfUgc(people, ugc, event)` gives the people of one area of an alert. A `Red Flag Warning` and a `Fire Weather Watch` name fire weather zones. These zones have codes of the same form and other borders, so they give a no read with the reason `fire-zone`.
- The county totals have no row for Puerto Rico. `parsePuertoRicoEstimates` of `puertoRicoEstimatesUrl(2025)` gives its municipios, in the same form.
- The island areas (60, 66, 69 and 78) have no Population Estimates. `parseIslandAreaCounts` of `islandAreaCountsUrl(area)` gives the counties of each area from the 2020 Census, with the year 2020.
- `ISLAND_AREAS` names the four areas. The reader checks that the sum of the county rows equals the total of the area.
- This package has no reader for the freely associated states (64, 68 and 70). Their zones give a no read.
- Connecticut changed its 8 counties to 9 planning regions in 2022. The NWS file names the old counties, and the county totals name the regions.
- `oldCountyPeople` adds the people of the towns of each old county, from `parseTownEstimates` of `townEstimatesUrl(2025, "09")` and `parseCountyChange` of `CT_CROSSWALK_URL`. The towns cover the state, so the sum is exact.
- Each row names its sources. `POPULATION_SOURCES` gives the title, the publisher, the license and the terms of each source. All the sources are public domain.

## The policy of the public servers

The Nominatim policy permits at most one request each second. The pace of the host keeps this rule for `geo.geocode`. A `User-Agent` that names your application is necessary, so `geo.geocode` has the field `userAgent`. `geo.route` has the optional field `userAgent`: the default is `@procedures/geo`. The OSRM demonstration server has a fair-use limit. Give `baseUrl` to use your own server of either kind.

## The host policy

The procedures that use the network send their requests with the `fetch` of the module. The default is the global `fetch`, so the root stays safe for a browser. The map data procedures also read `text()` and the headers of the response.

A Node host that serves other callers gives `createHostFetch()` of `@procedures/http` to `createGeoModule()`. Then the host policy examines each `baseUrl` and each `layerUrl`. It refuses a loopback, private or link-local address, unless the `allow` list of the host has it:

```ts
import { createHostFetch } from "@procedures/http";
import { createGeoModule } from "@procedures/geo/module";

const registry = createRegistry(createGeoModule({ fetch: createHostFetch({ allow: ["osrm.lan:5000"] }) }));
```

`mcpHostModules` of `@procedures/bundle-assistant` has a module of `geo` with this `fetch`. The dev-tools server uses it. A refusal is `FORBIDDEN` with the reason `host-not-allowed`.

## Map tiles on disk

The entry `@procedures/geo/tiles` is for Node only. The root of the package stays safe for a browser.

```ts
import { cachedTile, isTile } from "@procedures/geo/tiles";

const tile = { z: 12, x: 1205, y: 1539 };
if (isTile(tile)) {
  const png = await cachedTile(tile, { dir: "var/tiles", userAgent: "my-app/1.0 (me@example.com)" });
}
```

- `cachedTile` gets a tile from the server one time and keeps it. After that, it gives the kept file without a request.
- Each source has its own folder: `<dir>/<server>-<hash of the source>/<z>/<x>/<y>.png`. The path and the errors do not show the query of the address, because a query can have a key.
- The requests go at the pace of the host: one request at a time, with a rest of at least one second. After a 403 the host gets no request for one hour.
- Your own tile server can be faster. Give its pace with the option `pace`. The option `signal` stops the wait and the request.
- The default server is `OSM_TILES`, the standard tiles of OpenStreetMap. Their policy asks for a real `User-Agent` and for a cache, so `userAgent` is necessary.
- The options `source`, `extension`, `timeoutMs`, `maxBytes` and `fetch` change the server, the file extension, the time limit, the largest tile and the fetch function.
- An HTTP error, no answer, an empty body, or a body larger than `maxBytes` throws an error, and nothing is kept.
- A body that is not an image also throws, for example the login page of a network. With the extension `mvt` or `pbf`, a tile is a vector tile. Each file is written to a temporary name and then renamed.
- `isTile(tile, maxZoom)` tells if a tile exists at its zoom level. `tileUrl(template, tile)` fills `{z}`, `{x}` and `{y}`.
