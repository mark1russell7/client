---
"@procedures/geo": patch
"@procedures/http": patch
---

A request of a map data procedure that the host policy refuses takes no turn of the pace. Before, the refusal waited for the rest of the host, and the next request to the host waited for the refusal.

- `geoSend` examines the method and the host policy before the pace. It starts the new optional member `check` of the fetch.
- The fetch of `createHostFetch()` has `check`. It examines a URL with the host policy and sends nothing. The new type is `HostFetchCheck`.
- `createGeoPace(clock)` makes a pace on a clock. The default is the real clock. `geoPace()` uses it.
