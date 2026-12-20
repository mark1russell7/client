---
"@procedures/strategy-search": patch
---

Three streaming procedures give the record of a search run in parts: `strategy.search.sweepStream`, `evolveStream` and `greedyStream`. A row or a pick is one item, and the last item holds the rest of the record. Each stream calls the run with one result, so the two take the same input. The first item comes after the run ends.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. No procedure changes.
