---
"@procedures/bench": patch
"@procedures/bundle-mcp": patch
"@procedures/conventions": patch
"@procedures/files": patch
"@procedures/geo": patch
"@procedures/quantity": patch
"@procedures/site-pages": patch
"@procedures/sqlite": patch
---

More wraps have procedures for more entries of their libraries. No older procedure changes.

- `geo.shapefile.*` (8 procedures): read the records of a `.shp` file and the attributes of a `.dbf` file from their bytes.
- `files.archive.*` (4 procedures): list, read and write a ZIP archive in memory, and the CRC-32 of bytes.
- `conventions.permissions.*` and `conventions.workspace.*` (8 procedures): the permissions that a caller workflow does not grant, and the folders with a report of their API.
- `quantity.schema.*` (3 procedures): the JSON Schema of a unit, of an amount and of an amount with no limit.
- `bench.*` (27 procedures): the entries `/bandwidth`, `/code-stamp`, `/compute`, `/fresh` and `/stamp-gate`. They load at their first call.
- `sitePages.*` (40 procedures): the entries `/chrome`, `/config`, `/explorer`, `/offline`, `/react` and `/vite`. They load at their first call.
- `sqlite.tableSpecs.*` (6 procedures): the checks, the text and the SQL of tables as data. They are not tools of the MCP server.
- `sqlite.warning.isSqliteWarning`: the test of the experimental warning of `node:sqlite`. It is not a tool of the MCP server.
