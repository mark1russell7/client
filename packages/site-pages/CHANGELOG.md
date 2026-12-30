# @procedures/site-pages

## 0.77.1

### Patch Changes

- 76bc920: The release workflow publishes the package from this version. The version before it was the first one on npm.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/compiler@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/compiler@0.76.6

## 0.76.5

### Patch Changes

- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/compiler@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/compiler@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/compiler@0.76.3

## 0.76.2

### Patch Changes

- 473c168: More wraps have procedures for more entries of their libraries. No older procedure changes.
  
  - `geo.shapefile.*` (8 procedures): read the records of a `.shp` file and the attributes of a `.dbf` file from their bytes.
  - `files.archive.*` (4 procedures): list, read and write a ZIP archive in memory, and the CRC-32 of bytes.
  - `conventions.permissions.*` and `conventions.workspace.*` (8 procedures): the permissions that a caller workflow does not grant, and the folders with a report of their API.
  - `quantity.schema.*` (3 procedures): the JSON Schema of a unit, of an amount and of an amount with no limit.
  - `bench.*` (27 procedures): the entries `/bandwidth`, `/code-stamp`, `/compute`, `/fresh` and `/stamp-gate`. They load at their first call.
  - `sitePages.*` (40 procedures): the entries `/chrome`, `/config`, `/explorer`, `/offline`, `/react` and `/vite`. They load at their first call.
  - `sqlite.tableSpecs.*` (6 procedures): the checks, the text and the SQL of tables as data. They are not tools of the MCP server.
  - `sqlite.warning.isSqliteWarning`: the test of the experimental warning of `node:sqlite`. It is not a tool of the MCP server.
- @procedures/client@0.76.2
  - @procedures/compiler@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/compiler@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/compiler@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/compiler@0.75.1

## 0.75.0

### Patch Changes

- 05a2b6a: The new package `@procedures/site-pages` has the functions of `@mark1russell7/site-pages` as procedures, made from its types: the release page, the status page and the build tools of a static site.
  
  A function that sends a request to an address of its input has no procedure.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/compiler@0.75.0
