---
"@procedures/geo": patch
---

Two new procedures on OSRM, at the pace of the host (`polite-crawler/api`):

- `geo.table` gives the drive time in seconds and the distance in metres between each pair of points, in one request to the table service. A pair with no route gives `null`. The output also gives the point on the road of each input point.
- `geo.trip` gives the order of the points that makes the shortest drive from the first point, with the legs and the totals: a round trip, or a trip to a fixed end. It refuses the ends that OSRM does not support before the request.
- The pure functions `osrmTableExchange`, `osrmTripExchange`, `osrmTable`, `osrmTrip` and `osrmAnswer` make the requests and read the answers with no network. An error of OSRM (HTTP 400 with a code, for example `NoTrips`) gives its code and its message.
