---
"@procedures/json": patch
"@procedures/bundle-mcp": patch
---

`@procedures/json` edits a JSON text and keeps its layout.

- The function `withJsonValue(text, path, value)` sets one value. The other bytes stay: the spaces, the order of the keys, the form of the numbers, the line ends and a byte order mark. The root and the new entry `@procedures/json/edit` export it, and that entry loads no other package.
- The procedure `json.edit` gives the new text. An edit that is not possible fails with the new code `INVALID_EDIT`.
- `@procedures/bundle-mcp` has `json.edit` in `mcpExclude`, so the list of its tools does not change.

PATCH: before 1.0.0, a new feature raises PATCH. No export changes.
