---
"@procedures/compiler": patch
"@procedures/collections-graph": patch
"@procedures/strategy-search": patch
---

The exports generator has the codec `non-finite`. JSON has no number that is not finite, so `Infinity`, `-Infinity` and `NaN` are the strings `"Infinity"`, `"-Infinity"` and `"NaN"`, as in the JSON mapping of protobuf. The loader encodes such a number as its string in each output, and it decodes the string in an input. The field `nonFinite: true` of an overlay gives each number of the manifest the codec. With no field, the schema of a number does not change.

`collections.graph.stopOrder` and `strategy.search.crowdingDistances` get a procedure. Their wraps set `nonFinite`. No manifest of another wrap changes.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new overlay field is optional, and its default keeps the old schemas. An output that holds a number that is not finite now gives its string, not the number. Before, the check of a number output refused such a value.
