# @procedures/people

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

- Updated dependencies [06c78a4]
  - @procedures/access@0.77.0
  - @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- Updated dependencies [8876a02]
  - @procedures/access@0.76.6
  - @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- Updated dependencies [539495b]
- Updated dependencies [539495b]
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/access@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/access@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/access@0.76.3
  - @procedures/client@0.76.3

## 0.76.2

### Patch Changes

- @procedures/access@0.76.2
  - @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- @procedures/access@0.76.1
  - @procedures/client@0.76.1

## 0.76.0

### Patch Changes

- b111fc9: The packages use `@mark1russell7/collections` 0.13.3, and its functions in place of three local copies.
  
  - `@procedures/lib` finds a cycle of packages with `stronglyConnectedComponents`. The local copy of the algorithm of Tarjan is gone.
  - `@procedures/eventlog` and `@procedures/mongo` split a list with `chunk`.
  - `@procedures/collections-graph` has four new procedures: `componentHeights`, `cyclicComponents`, `reachableCompact` and `postorder`. `@procedures/collections` has `collections.partsOf`.
  - `defaultEq` of the library changed: `NaN` equals `NaN`, as in a native `Map`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/access@0.76.0

## 0.75.1

### Patch Changes

- @procedures/access@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- 05a2b6a: The new package `@procedures/people` has people, workspaces and projects as records, with 25 procedures. A host gives its stores, its login and its kinds of records to `createPeopleRecordsModule`.
  
  - `people.workspaces.*` has proposed changes with a decision, an archive, record grants and a grid of the rights.
  - `people.projects.*` has projects of any records, with merges, splits, shares and a ledger.
  - Each write is one commit with the version of its read. A stale commit reads again and checks each rule again.
  - Each operation gives a span, metrics and a log record for a refusal or a failure.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- Updated dependencies [a631fca]
- Updated dependencies [b1c6fae]
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [05a2b6a]
- Updated dependencies [311b893]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/access@0.75.0
  - @procedures/client@0.75.0
