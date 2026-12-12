---
"@procedures/client": patch
---

The search of a catalog uses the BM25 of `@mark1russell7/text/bm25`, the home of BM25. `searchDocuments`, `procedure.search` and the search listing of the MCP server give the same hits and the same scores as before. The client keeps only the weights of the fields, the match of the start of a word and the thesaurus.

Each search gives an internal span `catalog.search` with the counts of the search, and a point of the histogram `catalog.search.duration` in seconds. The count of the points gives the rate. A search that fails gives the span the status of an error, and the point the attribute `error.type`. With no OpenTelemetry SDK, the API does nothing. A patch, as the rule for 0.x gives for a feature.
