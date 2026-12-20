---
"@procedures/geo": patch
"@procedures/bundle-assistant": patch
---

New procedures with no effect: `geo.parseLatLon`, `geo.parseGeometry`, `geo.parseGeoJson` and `geo.lineReference`. A parse gives the `GeoError` of a refusal as a record. `geo.lineReference` answers many queries of one line. These procedures are not MCP tools of the assistant bundle.
