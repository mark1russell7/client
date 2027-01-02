# @procedures/files

## 0.78.0

### Minor Changes

- 26d73c9: This release has breaking changes. The range of `@mark1russell7/files` goes from `^0.0.13` to `^0.2.0`, and the procedures follow its functions.
  
  New procedures:
  
  - `files.findEntriesReport` gives the entries of a walk and each path that the walk left out, with the reason. An unreadable folder does not end this walk.
  - `files.archive.findEscapes` gives each entry of an archive that leaves the folder of an extract. `files.archive.listTarEntries` gives the entries of a tar archive.
  - `files.pathInside`, `files.pathKey`, `files.pathKeys` and `files.nameKey` give a path below a folder and the keys for a comparison of paths.
  - `files.path.joinPaths`, `files.path.parentPath`, `files.path.isPrefixPath` and `files.path.readPath` operate on paths as lists of steps.
  
  Each entry of `files.archive.listZipEntries` and `files.archive.readZipEntries` has a `kind` and a `mode`. The limit `folders` also gives the folders.
  
  To move:
  
  - `files.findEntries` enters a folder that a pattern names, also `node_modules`, an ignored folder or a link. Name that folder in no pattern to leave it out.
  - `files.findFiles` gives no files for a pattern below a file, where it gave an error. It gives an error for a named path that the system does not let it read.
  - A glob with more than 4,096 alternatives or wildcards gives an error. Divide such a glob.
  - A ZIP name with no UTF-8 flag is UTF-8 or code page 437, where it was Latin-1. An archive with bytes that its records do not count gives the error `bad-record`.
  - A ZIP64 archive gives its entries, where it gave the error `zip64`. To keep the old limit, count the entries and the bytes.
  
  MINOR: changed results of the procedures, before 1.0.0.

### Patch Changes

- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7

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

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/compiler@0.74.1

## 0.74.0

### Patch Changes

- 74c1dd2: The README tells which entries of `@mark1russell7/files` the procedures cover. The entry `/archive` has no procedure, and a test holds one decision for each of its functions.
- 3850c2e: Seven new packages give the functions of seven libraries as generated procedures: `files`, `rigor-chaos`, `package-id`, `market`, `rigor-proxy`, `rigor-testkit` and `service`.
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [3850c2e]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
  - @procedures/compiler@0.74.0
  - @procedures/client@0.74.0
