---
"@procedures/geo": patch
---

Map tiles are kept for each source, asked at the pace of their host, and examined before they are kept.

- `cachedTile` keeps each source in its own folder of `dir`. Before, a second tile server got the kept tiles of the first one. The files of the earlier versions are not read, because their server is not known. Delete them.
- `cachedTile` sends at the pace of the package: one request at a time for a host, and a rest between two requests. The new options `pace` and `signal` change the pace and stop a request.
- `cachedTile` does not keep an empty body or a body that is not a tile, for example the login page of a network with HTTP 200.
- `geo.geocode` and `geo.route` give `attribution`, the copyright text that a map of the result shows.

PATCH: repairs, and new optional options and outputs.
