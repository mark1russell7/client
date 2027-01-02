---
"@procedures/geo": patch
---

A map request ends in time, keeps the reason of its server, and shows its metrics.

- `timeoutMs` is now the time limit of the full call: the queue, each rest, each send and all the pages. `geo.arcgisFeatures` and `geo.ogcFeatures` have a default of 120 seconds and a maximum of 600 seconds.
- A short time limit or a bad `User-Agent` of one caller does not stop the host for the other callers. `geo.geocode` and `geo.route` refuse a `User-Agent` that is not printable ASCII.
- `geo.arcgisFeatures` and `geo.ogcFeatures` stop with an error when the server gives a page again.
- The error of a refused query has at most 300 characters of the answer of the server. No span and no log record has them.
- A body above the limit stops during the read.
- Each procedure that uses the network gives its duration and its errors, and each request its duration and its wait. A hazard request gives one CLIENT span, not two.

PATCH: repairs of the documented behavior, before 1.0.0.
