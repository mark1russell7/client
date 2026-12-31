# @procedures/pages

## 0.77.2

### Patch Changes

- Updated dependencies [7506b23]
- Updated dependencies
  - @procedures/datastore@0.79.0
  - @procedures/client@0.77.4
  - @procedures/media@0.77.2

## 0.77.1

### Patch Changes

- fbcc6f5: New versions of the home packages give new procedures: the due, the first and the last fire time of a schedule (`algebra.cron.dueFire`, `firstFire`, `lastFire`), the cycles of a directed graph (`collections.graph.directedCycles`, `cycleThrough`), the unique keys of a list (`collections.uniqueKeys`), and the facts, the check and the copy of the databases of a folder (`sqlite.databaseFacts`, `checkDatabases`, `copyDatabases`, `databaseNames`). The four sqlite procedures are not tools of the MCP server yet. The charts of `@procedures/pages` accept the field kind `json` and the field role `content` of splay.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [663d132]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/datastore@0.78.0
  - @procedures/media@0.77.1

## 0.77.0

### Patch Changes

- Updated dependencies [06c78a4]
- Updated dependencies [4672d55]
- Updated dependencies [4672d55]
  - @procedures/access@0.77.0
  - @procedures/datastore@0.77.0
  - @procedures/client@0.77.0
  - @procedures/media@0.77.0

## 0.76.6

### Patch Changes

- Updated dependencies [8876a02]
  - @procedures/access@0.76.6
  - @procedures/datastore@0.76.6
  - @procedures/client@0.76.6
  - @procedures/media@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [539495b]
- Updated dependencies [539495b]
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [d00f877]
- Updated dependencies [d00f877]
  - @procedures/access@0.76.5
  - @procedures/datastore@0.76.5
  - @procedures/media@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [694fe81]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/datastore@0.76.4
  - @procedures/client@0.76.4
  - @procedures/access@0.76.4
  - @procedures/media@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/access@0.76.3
  - @procedures/client@0.76.3
  - @procedures/datastore@0.76.3
  - @procedures/media@0.76.3

## 0.76.2

### Patch Changes

- Updated dependencies [473c168]
- Updated dependencies [4342007]
  - @procedures/datastore@0.76.2
  - @procedures/access@0.76.2
  - @procedures/client@0.76.2
  - @procedures/media@0.76.2

## 0.76.1

### Patch Changes

- Updated dependencies [64acfc1]
- Updated dependencies [64acfc1]
  - @procedures/datastore@0.76.1
  - @procedures/access@0.76.1
  - @procedures/client@0.76.1
  - @procedures/media@0.76.1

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
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [410ed5c]
- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/datastore@0.76.0
  - @procedures/access@0.76.0
  - @procedures/media@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
  - @procedures/datastore@0.75.1
  - @procedures/media@0.75.1
  - @procedures/access@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- ca69b03: The entry `@procedures/client/observed` has the span of a part of a call and the time budget of a call of a host. `observedPart` puts a part in a child span with a point of its histogram and a log record of a failure. `withinBudget` ends the wait for a function after its time budget, on a clock that a test can give. The pages use the two functions, and their copy goes away. Their spans, metrics and errors stay the same.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- Updated dependencies [a631fca]
- Updated dependencies [b1c6fae]
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [311b893]
- Updated dependencies [311b893]
- Updated dependencies [9562742]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [311b893]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [b81996c]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/access@0.75.0
  - @procedures/client@0.75.0
  - @procedures/datastore@0.75.0
  - @procedures/media@0.75.0

## 0.74.1

### Patch Changes

- @procedures/datastore@0.74.1
  - @procedures/access@0.74.1
  - @procedures/client@0.74.1
  - @procedures/media@0.74.1

## 0.74.0

### Patch Changes

- 908a648: A file reference that any document can hold, and the read of the file through the document.
  
  - A document of any type holds a stored file as the value `{ "$file": <id> }`, with the optional fields `type` and `name`. `findMediaRefs` examines each reference of a document, and `mediaRefAt` gives the reference at a JSON Pointer.
  - The new option `holders` of `createMediaModule` gives a holder for each kind of document. With it, the module has the read procedure `media.ref.read` in place of `media.read`. A reader gets the bytes only through a document that references the file, with the rights of that document.
  - Each call of `media.ref.read` gives a span, a point of `procedures.media.duration`, and a log record for a failure.
  - `pages.change` refuses a bad file reference in the props or the rows of a block. `pageMediaHolder` of `@procedures/pages` gives the holder of the pages.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 333fc00: One home for the telemetry wrapper of a package of procedures.
  
  - The new entry `@procedures/client/observed` has `createProcedureTelemetry`, `errorTypeOf`, `OBSERVED_ATTRIBUTES` and `OBSERVED_DURATION_BUCKETS`. It gives a span, a duration point and a log record for each call.
  - The packages `apps`, `pages` and `workflow` each had a copy of `observed`. They now call the new entry. Their names, their metrics and their attributes stay the same.
  - A failed call of `pages` now has an exception event with the type of the error only. The event had the message and the stack of the error before. The status of a failed call of `apps` now has the type of the error as its message.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 5034113: Two procedures for chart documents: `charts.check` and `charts.propose`.
  
  - `charts.check` gives the result of `checkChart` of `@mark1russell7/splay/chart`: the chart, or the path of its first bad field. With a catalog of the host, it also checks the viewer and its options.
  - `charts.propose` gives the result of `proposeCharts`: the charts that fit the fields of a source, the best first.
  - Each call has a span, a point of `procedures.pages.duration` and a log record for a failure.
  - In `@procedures/apps`, the two procedures need the right `pages.read`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 333fc00: A store of the pages on a datastore, in the new entry `@procedures/pages/datastore`.
  
  - `withPageTable` adds the table of the page documents to a catalog. Each page, version document and proposal document is one row of it.
  - `datastorePageStore` gives a `PageStore` on a datastore of `@procedures/datastore`. A commit is one write of the datastore with the row versions that it read.
  - `addPage` writes a new page and the document of its first version.
  - The contract tests of a `PageStore` run on the memory store of the tests and on a datastore with the memory and the SQLite adapters.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- cb2cc5e: A draw reads only the procedures that its caller can call.
  
  - `pages.draw` applies the expose rule of the server to each source of the kind `procedure`, before the cache. A closed procedure gives the failure `REFUSED`, and its block shows the reason with no rows.
  - `pages.read` withholds the same bindings and actions. `components.draw` gives a problem at `/binding/source/name`.
  - The span of `pages.draw` has the count of the refused reads in `procedures.pages.refused`.
  
  Before this change, a source with `cached: true` and an adapter of `components.draw` did not go through the rule.
  
  A patch: a server with no expose rule keeps its behavior.
- 177e0b6: `pages.read` hides each text of a page that names a workspace that the reader or the page cannot read.
  
  - The title, the tab labels, the title and note of a block, and the label and icon of an action get the marker `HIDDEN_TEXT`.
  - The props and rows of a block, and the initial value and schema of a state field, get the marker `HIDDEN_VALUE`.
  - The value of a `set` action gets `HIDDEN_ARGUMENTS`. A binding with such a text is withheld.
  - The note and the words of an open proposal get `HIDDEN_TEXT`.
  - Each marker has an entry in `withheld` with its JSON Pointer. The words name no workspace.
  - `pages.change` refuses a change with a marker in any place, and a proposal note that is a marker.
  - The function `workspaces` of a host has the time budget of the store. A stalled host gives `STORE_TIMEOUT` with the operation `workspaces`, not a held read.
  - The new option `storeClock` sets the timer of the store budget.
  
  A patch: the rule for 0.x gives a PATCH for a bug fix.
- Updated dependencies [1e99222]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [b161e9f]
- Updated dependencies [f93ffc2]
- Updated dependencies [20898a9]
- Updated dependencies [954ffd3]
- Updated dependencies [dc9420c]
- Updated dependencies [7734263]
- Updated dependencies [3ec54c7]
- Updated dependencies [f6887c1]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [908a648]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/access@0.74.0
  - @procedures/client@0.74.0
  - @procedures/datastore@0.74.0
  - @procedures/media@0.74.0

## 0.73.0

### Patch Changes

- daa9ed2: Hidden arguments in `pages.read`, and a time budget with typed errors for the store of the pages.
  
  - An action whose fixed arguments name a workspace that the reader cannot read keeps its place. Its arguments are the marker `HIDDEN_ARGUMENTS`, and `hasHiddenArguments` finds it. `pages.change` refuses a change that writes the marker.
  - Each call of the store has a time budget, the field `storeBudgetMs` of the field `pages` (5000 ms). A failed call gives `STORE_TIMEOUT` or `STORE_FAILED` with the operation and the field `retryable`. The words of the store error do not go to the caller.
  - Each call of the store has the span `pages.store` and a point of the histogram `procedures.pages.store.duration`.
  - A speed gate for `pages.read` and `pages.draw`, fault tests of the store, and the package in the mutation lane.
  
  A patch: the rule for 0.x gives a PATCH for a feature and for a fix.
- 351c245: Three procedures for page documents: `pages.read`, `pages.change` and `pages.draw`. The store of the pages is a parameter of the host.
  
  - A read through a page is the intersection of the rights of the caller and the rights of the workspace of the page. A source outside of it gives the reason and no rows.
  - The key of a cached source holds the class of rights of the reader.
  - `pages.change` saves typed changes as a version, keeps them as a proposal, or decides a proposal change by change. An old base gives `CONFLICT`. No procedure makes or removes a page.
  - `pages.draw` checks the output of a call against the JSON Schema of its state field. An output that does not fit gives `BAD_OUTPUT`, and the state stays the same.
  - Each call has a span, a duration point and a log record for a failure. Each read of a source has a child span.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- @procedures/access@0.73.0
  - @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- 26ff3ff: The new package `@procedures/pages` gives the catalog of view components as five procedures. They are `components.list`, `components.describe`, `components.rank`, `components.validate` and `components.draw`, as thin calls of the entry `/catalog` of `@mark1russell7/splay`. A host gives its catalog, its source adapters and its step runner to `createPagesModule`. `components.draw` checks the props first. Then it reads the rows inline or through a binding, and gives a draw plan or the problems. Each read has a bound: a row limit of the plan, a row limit and a time budget for each step of a binding, and a time budget for the read of the source. Each procedure gives a span, a point of the histogram `procedures.pages.duration` and a log record for a failure. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
