# @procedures/apps

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- 4395c07: The changes of an `app/1` manifest, in the new entry `@procedures/apps/changes`.
  
  - `AppChange` is a typed change: `set`, `add`, `remove`, `edit` or `rename`. Each change holds the value before it and the value after it.
  - `applyAppChanges` applies the changes in order. A change that does not fit gives a problem with the JSON Pointer of the change.
  - `inverseOf` gives the changes that undo a list of changes. `diffApps` gives the changes from one manifest to another.
  - A rename of a shape, an operation or a role also renames each reference to it, also in the power lines.
  - Each power line and the list `rights` is a single field. A `set` changes the whole line, and `null` is an absent line.
  - `emptyApp` is the manifest before version 1. `readAppDoc` reads a manifest from data, and gives a problem for a bad value. It does not cause an error at any time.
  - `readAppDoc` refuses a list, also a list in an item, or the power lines, with more items than `APP_LIST_LIMIT` (1000). It also refuses a manifest with more values than `APP_VALUE_LIMIT` (20000).
  - `applyAppChanges` and `apps.applyChanges` refuse more changes than `APP_CHANGE_LIMIT` (1000). `apps.applyChanges` also refuses a result that is too large for `readAppDoc`.
  - `diffApps` uses O(n log n) time and O(n) memory for a list of n items.
  - `readAppChange` reads a change from data, with the path of the first bad field. `appChangeText` gives the words of a change for a person.
  - The root field `$schema` is a single field. A `set` to `null` removes it.
  - The procedures `apps.diff` and `apps.applyChanges` give the diff and the apply as typed calls. The family `apps` names them, with the right `apps.read`.
  - The counter `apps.check.problems` counts each problem of a manifest of `apps.diff` and `apps.applyChanges` with the code `manifest`. Thus one refused manifest can add more than 1. The problem of the changes has the code `change`.
  - `APP_CHANGES` is the change algebra for the entry `/versions` of `@mark1russell7/coeval`.
  
  A fix of `checkApp`: a stored shape with a high version made one problem for each missing upgrade step. A version of 100000000 used all the memory.
  
  - The schema refuses a version of a shape above `SHAPE_VERSION_LIMIT` (1000).
  - A stored shape gives one problem `missing-upgrade`, for its first missing step.
  
  A patch: the rule for 0.x gives a PATCH for a new feature and for a fix. The entry and the procedures are new, and no released export goes or changes its type.
- 2392f6b: The needs rule for a proposal of an agent: it adds no need beyond the needs of the saved app.
  
  - The new entry `@procedures/apps/needs` has `checkNeeds`, `extraNeeds`, `leastNeeds`, `narrowed`, `extraCount`, `hasExtraNeeds`, `extraNeedsText` and `NO_NEEDS`. The root entry exports them too.
  - A need is one name in a line of the powers, one dependency on an app, or one right. Another version range is another dependency.
  - The new procedure `apps.checkNeeds` gives the same answer. The right `apps.read` permits it.
  - Each call counts its extra needs by kind in `apps.needs.extra`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- cb2cc5e: The procedure families of an app, and the rights of each call.
  
  - `APP_FAMILIES` is the one list of the procedures that an app can call: tables, workflows, pages and apps. Each procedure names the right that it needs, for example `tables.read`.
  - A manifest of `app/1` can name its rights in the new optional field `needs.rights`. `checkApp` finds a right that no family has, with the code `unknown-right`. `describeApp` gives the rights.
  - `rightsOfCall` gives the rights that the app needs and the caller also has. An app never gets more than its needs, and never more than its caller. `permitsProcedure` refuses each procedure outside the families.
  - The family `pages` has two rights. `pages.read` is for the catalog, `pages.read` and `pages.draw`. The new right `pages.write` is for `pages.change`.
  - `datastore.capabilities` and the calculations `datastore.catalog.*` need `tables.read`.
  - `exposeOfRights` gives the rights of a call as the expose rule of a `ProcedureServer`. The server then refuses each call outside the rights.
  - The procedure `apps.families` gives the list with the schemas of the procedures that the host has. The procedure `apps.rightsOfCall` gives the rights of a call and the procedures that they permit.
  - `asApp` puts the name of the app on each span and each log record of a call, as `apps.app.name`. The name goes across internal calls, and no metric gets it.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. The new field is optional, so each manifest of today stays valid.
- b161e9f: A table column of the type `file`: a cell holds media documents.
  
  - A cell of the type `file` is a list of names of media documents. The datastore refuses each other value.
  - The procedures `datastore.file.list` and `datastore.file.read` give the files of a cell and their bytes. The rights of a file are the rights of its row. The host gives them with the new option `files` of `createDatastoreModule`.
  - The new entry `@procedures/datastore/file-cell` is the client part: the upload after a drop, the value of the cell, the read of a file, and the types that a page can open.
  - The store of `@procedures/media/store` has the method `open`. It gives the status of a document to a host with no owner token.
  - `@procedures/browser` exports `CdpConnection`, for a test that drops a file or clicks.
  - The right `tables.read` of an app permits the two new procedures.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 7734263: A planner splits a `query/1` document between a store adapter and the core of the datastore.
  
  - The store does the first steps of a query, while each one has the level `store`. Before, the store did the whole query or nothing.
  - The core does each later step over the rows of the store, on 10,000 rows at most.
  - A step with the level `none` refuses the query before a read, with the name of its capability.
  - `Datastore.explain`, `explainQuery` and the procedure `datastore.explain` give the program that does each step.
  - `StorePlan` has the optional field `maxRows`: the most rows that the core takes.
  - A store can now get a query with only the first steps of the query of a person. It is a good `query/1` document.
  - The right `tables.read` of an app permits `datastore.explain`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 3ec54c7: The procedures `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand`.
  
  - They change the spelling of a saved query: names to ids, ids to the current names, and steps along links to plain joins.
  - They read the current catalog of a store of the host, or a catalog of the input.
  - The option `storeOf` of `createDatastoreModule` can give a store with its `catalog`. A store with no catalog gives the code `NOT_FOUND`.
  - Each call has a span and a point of `procedures.datastore.duration`, with no name, id or value of the query.
  - A contract test joins the stored form of coeval and the reader of the datastore.
  - The datastore needs `@mark1russell7/coeval` 0.39.7 or later.
  - The right `tables.read` of an app permits the three new procedures.
  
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
- f6887c1: `workflow.outputChoices` is a new procedure and a new tool of the dev-tools MCP server. It takes `{ doc, at }` and gives the values of other jobs that `workflow.takeOutput` can write at the path. Each choice has the `label` that `takeOutput` takes. The right `workflows.read` of `@procedures/apps` permits it, because it changes nothing.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0

## 0.73.0

### Minor Changes

- 5248b9d: The powers of an `app/1` manifest follow the shapes. `needs.powers` is an object with one optional line for each power, and each line names the shapes that get the power.
  
  - There are ten lines: `pages`, `versions`, `events`, `sync`, `search`, `notifications`, `files`, `comments`, `schedules` and `presence`. The last two are new. Import and export waits for its first app.
  - The line `schedules` names operations. The platform starts them, and the workspace sets the time.
  - The check examines each shape of a line. Versions of a stream or an event give the problem `wrong-shape` with the path of the field, also when a table of the same app can have versions.
  - No line is a must. An app with one workflow and no page passes `apps.check`.
  - `apps.describe` also gives the powers that each shape has, and the operations on a schedule.
  
  A minor: the change breaks the API, and before 1.0.0 a breaking change raises MINOR. The form of `needs.powers` changes, and the problem code `power-without-shape` is now `wrong-shape`.
  
  To move a manifest, write each power as a line with the names of its shapes. For example, `"powers": ["pages", "search"]` becomes `"powers": { "pages": ["note"], "search": ["note"] }`. An app with no power has `"powers": {}`. The manifests of `apps.ofArtifact` have the new form.

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- ee505b7: A new package: `@procedures/apps` makes an app into data. An app is a manifest of the format `app/1`, and a person, a builder and an agent write the same form.
  
  - The manifest has seven parts: identity, shapes, operations, access, needs, history and lifecycle. A page is not a part. It is one power in the needs.
  - `APP_SCHEMA` is the JSON Schema of the format, draft 2020-12. The check of the schema uses the entry `/schema` of `@mark1russell7/optional`.
  - `checkApp` gives each problem with the path of its field and its JSON Pointer. It finds duplicate names and names that point at nothing. It also finds unknown powers, missing upgrade steps and cycles of dependencies.
  - The search of cycles uses `stronglyConnectedComponents` of `@mark1russell7/collections`.
  - The procedures `apps.check` and `apps.describe` are pure. Each call has a span, a duration histogram and a count of problems. A failure also has a log record.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. The package joins the fixed group of `@procedures/client`.
- 8303774: A folder of a site reads as an app. `appOfArtifact(artifactJson, folder)` reads the settings file `artifact.json` of a folder as a manifest of `app/1`.
  
  - The folder gives the name of the app. Each collection gives a stored table with an operation that reads it and one that writes it. The rules of the database give the roles and the grants.
  - The result has the list of the gaps. A gap names a field that has no place in `app/1`, a missing value or a bad value. `checkApp` accepts each manifest of the reader.
  - A rule that the reader cannot read in full opens no collection.
  - The procedure `apps.ofArtifact` is pure. Each call has a span, a duration and a count of the gaps by code.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
