---
"@procedures/geo": patch
"@procedures/bundle-assistant": patch
---

The new procedure `geo.ogcFeatures` gives the items of an OGC API Features collection in a box as GeoJSON. It asks for the first page, then it follows the `next` link of each page. The query can have a CQL2 filter, other query parameters, a time and the properties. A `next` link to another origin is an error. The pure parts are exported: `ogcItemsUrl`, `ogcExchange`, `ogcPage` and `isOgcItemsUrl`. They work in a browser, and the fetch stays with the caller.

`geo.ogcFeatures` is in `@procedures/bundle-assistant`, but it is not an MCP tool. It reads a collection of any host, so a tool call can carry data out in the URL.
