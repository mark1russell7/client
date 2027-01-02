---
"@procedures/geo": patch
"@procedures/bundle-assistant": patch
"@procedures/mcp-dev-tools": patch
---

The shapes of a map, the people of a zone and the elevation at a point.

- `geo.elevation` is a new procedure: the elevation in metres at points of the United States, from the USGS 3D Elevation Program. A point with no sample in the answer has `noSample: true`. It is a tool of `@procedures/bundle-assistant`, and of the server of `@procedures/mcp-dev-tools`.
- `osmFeatures` puts an inner ring in the smallest outer ring that has it, for example a pond on an island in a lake.
- `geo.arcgisFeatures` and `geo.ogcFeatures` give the features of a page also when one geometry is not valid. That feature is in the new field `skipped`. Before, the call failed.
- `fitZoom` uses the smallest arc of longitudes, so points on the two sides of the antimeridian give a close view. The new function `fitCenter` gives the middle of that arc. Use it for the corner of the view.
- `zonePeople` has the option `zones`. A row of `parseZoneCounty` has the count of the zones of its county, so a part of the rows gives the same split. The fields `unnamed` and `absentCounties` tell when rows are missing.
- `ugcPeople` gives a no read for a county with no count. Before, the county had no entry.
- `peopleOfUgc` gives the people of one area of an alert. A fire weather zone gives a no read, not the people of a public zone.
- `parsePuertoRicoEstimates` refuses a year before 2020. Before, 2019 gave the base count of April 1, 2020.

PATCH: repairs, and new optional fields and functions.
