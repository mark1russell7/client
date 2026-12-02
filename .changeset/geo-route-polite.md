---
"@procedures/geo": patch
---

`geo.geocode` and `geo.route` send their requests at the pace of the host, through `polite-crawler/api`, as the other procedures that use the network do. The pace keeps one request in progress for each host and a rest of at least one second, the rule of the Nominatim policy. After a 429, 502, 503 or 504, the procedure sends the request again. `geo.route` has the new optional input `userAgent`. The new pure functions `nominatimSearchUrl`, `nominatimFirst`, `osrmRouteUrl` and `osrmRouteResult` build the two requests and read the answers. A fetch with only `json()` still works for the two procedures. The functions `geocode` and `drivingRoute` do not change: they send at once, with no pace.
