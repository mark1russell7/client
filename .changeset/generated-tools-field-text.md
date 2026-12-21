---
"@procedures/compiler": patch
"@procedures/bundle-assistant": patch
"@procedures/bundle-mcp": patch
---

A generated procedure becomes an MCP tool when each field of its input, and each field of an object output, has a description. The model reads these descriptions to call a tool.

- `@procedures/compiler` has two new functions. `fieldsWithoutText(manifest, procedure)` gives the fields of a procedure of an exports manifest with no description. `proceduresWithoutText(manifest)` gives the keys of the procedures with such a field.
- `@procedures/bundle-assistant` gives 28 generated procedures of `geo` as new tools: the procedures with a description for each field, for example `geo.areaSquareMeters`, `geo.sunPosition` and `geo.viewshed`. Each one is pure. The other generated procedures of `geo` stay out of the tools until the home gives the text of their fields. `geo.distanceKm` stays a tool.
- `@procedures/bundle-mcp` keeps the generated procedures of `@mark1russell7/cue` out of the tools by the same rule. The tools do not change, because the home gives no text for the fields yet.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The compiler has two new exports, and the assistant bundle has new tools. No tool goes away, and no schema changes.
