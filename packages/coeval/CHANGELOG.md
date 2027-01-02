# @procedures/coeval

## 0.78.0

### Minor Changes

- 26d73c9: This release has breaking changes. The range of `@mark1russell7/coeval` goes from `^0.39.9` to `^0.43.1`, and the schemas of the procedures follow its types.
  
  New procedures:
  
  - `coeval.domainModule` gives the source of the module of a domain from its definition as data. `coeval.domainContentId` gives the content id of a definition.
  - Each other new function of the library with JSON inputs and a JSON output is a procedure too. Examples are `coeval.query.explainSqlite`, `coeval.query.readsOfQuery`, `coeval.versions.rebaseOf` and `coeval.versions.nearestCheckpoint`.
  
  To move:
  
  - `coeval.versions.decide` takes `head`, an object with `version` and `doc`, in place of `now`. The proposal needs the field `base`: the version that it starts from. Change `{ algebra, now: doc, proposal, keep }` to `{ algebra, head: { version, doc }, proposal: { ...proposal, base }, keep }`.
  - An effect in a result, for example of `coeval.effectsOfVerb` and `coeval.formulaFacts`, is a capability: a text, or a list of keys. Before, it was a text.
  - A problem of `coeval.versions.decide` can have the kind `base`, and a problem of `coeval.versions.replayAt` can have the kind `checkpoint`. A problem of `coeval.checkSteps` can have the value `duplicate-id`.
  
  MINOR: a changed input of a procedure, before 1.0.0.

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

- 473c168: The wraps follow the newest versions of their libraries, and each new function has a procedure or a reason. No older procedure changes.
  
  - `algebra.*` (28 procedures): the models of a network card, of netfilter, of routes and of a failover.
  - `algebra.clock.*` (22 procedures): calendar dates, recurrences, schedules with holidays, and the texts of an instant.
  - `algebra.cron.*`, `algebra.openingHours.*` and `algebra.availability.*` (7 procedures).
  - `statistics.*` (13 procedures): two modes, clusters, strata, linear histograms, the reliability of sets and the indices of a Saltelli design.
  - `quantity.*` (4 procedures): the product and the quotient of two units, and the factor between two units.
  - `coeval.query.*` (5 procedures): a query from and to Cypher.
  - `conventions.*` (3 procedures), `boundaries.*` (2), `generators.millsRatio` and `typeset.fonts.inspect.shapingBudget`.
- @procedures/client@0.76.2
  - @procedures/compiler@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/compiler@0.76.1

## 0.76.0

### Patch Changes

- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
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

- a631fca: A new wrap made from the types of its home: `@procedures/coeval` has the functions of `@mark1russell7/coeval` that take data. The entries `./layers`, `./query` and `./versions` have their procedures too.
  
  Two procedures are written by hand. `coeval.formula.evaluate` evaluates a formula of the standard formula language with the values of its names, and `coeval.formula.check` gives its problems and the names that it reads. A machine of the home holds functions, so the procedures use the standard machine.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package adds procedures and changes no procedure of another package.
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
