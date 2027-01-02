---
"@procedures/geo": minor
"@procedures/mcp-dev-tools": patch
---

Small repairs of the map data, the routes, the addresses, the public data readers and the tiles.

Behavior that a caller can see:

- `geo.arcgisFeatures` and `geo.ogcFeatures` always end. They stop at `maxFeatures`, at `maxRequests` (100 by default), and at a page with no new feature.
- A next link to another origin, or an error on a later page, ends the pages. The output keeps the features, and `stopped` gives the reason.
- The feed procedures put a bad row in `skipped` with its reason. They throw only when each row is bad.
- A point that is not on the map, an empty list of a selector, and a base URL with a query are refused.
- `osrmTrip` refuses a trip with a different start or end than the request. A waypoint with no distance to the road is an error, not 0 metres.
- `geo.geocode` refuses an answer that is not a list. An abort gives the reason of the caller.
- The population readers accept quoted names. They refuse a file with no row, a cut file and a count that is not a whole number.
- `fitZoom` and `tilesFor` refuse a size that is not finite, a zoom out of range and a view with too many tiles.
- `locateAddress` gives `no-street-line` for an empty street, and it knows units, fractions and ranges of house numbers.
- `geo.lineReference` has a limit for its lists.
- `cachedTile` shares one request between calls of the same tile. It throws the error of a folder that it cannot read.
- The span of a route request does not have the points.
- A 401 or a 403 from a server that the input names does not stop the host for other callers.

New options and functions:

- `geo.route` also gives `meters` and `seconds`.
- An interpolated address has `beyondMeters`, the distance past the known houses, and a match has `area`.
- `HazardFeedError` has `code` and `retryable`.
- `zoneCountyFileDate` gives the date in the name of a zone and county file.
- The entries `./mercator` and `./us` load no procedures.

What to change in your code:

- Do you read all pages of `geo.arcgisFeatures` or `geo.ogcFeatures`? Read `truncated` and `stopped`, and raise `maxRequests` for a large layer.
- Do you catch an error for one bad row of a feed? Read `skipped`.
- Does your base URL have a query? Give the URL with no query.
- Do you use `getJson`, `geocode` or `drivingRoute`? They are deprecated. Use `geoSend`, `geoGeocode` or `geoRoute`.

MINOR: before 1.0.0, a change of a behavior that a caller can read raises the minor number.
