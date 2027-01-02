# @procedures/access

## 0.77.3

### Patch Changes

- 57bdf50: A subscriber with a rule of the rows gets better change hints.
  
  - `watchStorageChanges()` gives each hint the row before the change and the row after it. A subscriber with a rule gets the ids of its rows, and the delete of each row that leaves its rule. The row before needs `changeStreamPreAndPostImages` on the collection.
  - The hint of a raw write carries the row from before that raw write, and each row since then. `HintImages` has the new optional list `between` for them. When a write of the same process comes before the adoption of the raw write, the watcher publishes that write too. The watcher keeps these rows for 10,000 documents. Over that limit, it drops them, and each of their partitions gets one reset hint.
  - `CollectionAdmission` has the new optional function `rightsKey`. A re-check of a subscription that gets another key gives a `reset` hint, also after `recheck.maxAge` with no signal.
  - `@procedures/access` exports `accessAdmitsAll()` and `accessRightsKey()`, from the same rules as `accessAdmitItem()`. `Access` has the new method `conditionsOn()`.
  
  PATCH: new optional parts and new exports, before 1.0.0. A collection without `rightsKey` has the re-checks of before.
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7

## 0.77.2

### Patch Changes

- 66351ec: Add the access rules of a store.
  
  - `@procedures/datastore/access` has the rules as data: the rights of holders on the store, on a container or on a field. `storeReach` gives the rights of one person. A rule narrows the rights that the host gives, and it does not widen them.
  - `keyedRules` and `namedRules` change between the names of a person and the ids that a host keeps. So a rename opens nothing.
  - `reachInCatalog` also closes a formula that reads a hidden field. `readsOfReach` gives the test of `readablePart`, and `draftReachOf` gives the rights of `checkDraft`.
  - The procedures `datastore.access.check`, `datastore.access.name` and `datastore.access.reach` do the same for a caller with no import. The rights of an app have them in `tables.read`.
  - `@procedures/access/rights` gives the class `Access` with no procedure and no schema, so a browser can use it.
- Updated dependencies [e1c092a]
  - @procedures/client@0.77.6

## 0.77.1

### Patch Changes

- 965ab80: The checked save and the checked delete of entries are procedures. A SQLite file with the tables of a different program opens in more cases.
  
  - `datastore.entries.save` and `datastore.entries.delete` give the results and the refusals of `saveEntries` and `deleteEntries` to a caller over HTTP, WebSocket or MCP. The host gives the store, the container and the rights with its new option `entriesOf`. In `@procedures/access`, the right `tables.write` permits the two procedures.
  - With `foreign: "use"`, the SQLite adapter opens a file whose table has no row and no column of the catalog. Before, the open stopped with a syntax error.
  - With `foreign: "use"`, two names that differ only in the case of their letters are one name, as in SQLite. Before, the values of such a column were lost, and a table with such a name stopped the open.
  - A table that has rows and no column `_id` gives the refusal `FOREIGN_TABLE`, and its rows stay.
- Updated dependencies
  - @procedures/client@0.77.2

## 0.77.0

### Patch Changes

- 06c78a4: Add the procedure `apps.checkInstructions` and its function `instructionsProblem`: the check of a text of instructions that has no manifest. It has the rule of the field `instructions` of `app/1`, and gives the problem in words. The family `apps` of `@procedures/access` has the new procedure as a read.
- @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- 8876a02: Add entries for a page that shows a store, and for the host of that page. They have plain functions with no `node:` import, and a size budget.
  
  - `@procedures/datastore/define` gives the part of a catalog that a reader sees, the names in a document, and the changes of a define form.
  - `@procedures/datastore/query-text` gives the plan of a query in words. The answer of `datastore.explain` has them in `lines`, and `whole` names each table with no filter.
  - `@procedures/datastore/time` has the pages of an event log and of a series, and a log with only the events that a reader sees.
  - `keyDocuments` of `@procedures/datastore/contract` gives documents over the keys of an adapter. `KEY_DOCUMENT_LINES` has its capability lines.
  - The procedures `datastore.catalog.part`, `datastore.document.toNames` and `datastore.document.toStored` do the same for a caller with no import. The rights of an app have them in `tables.read`.
  - `@procedures/datastore/faults` has the reasons for which a store does not answer, in words for a person. The procedure `datastore.fault.list` gives them to each caller.
  - `@procedures/datastore/frames` has the frames of the answers of a store: pages, large results, writes one after the other, and the bytes of a file. The procedure `datastore.catalog.tables` gives the tables that a query reads from the containers.
- @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- 539495b: Add the procedures `access.model.diff` (each decision that differs between two workspace models) and `access.flow.check` (the paths of data between two workspaces), and the function `decisionCount`.
- 539495b: Add the procedure `apps.nextSteps`: two or three changes that a person can ask an agent for, from the manifest and the saved workflows, with no call of a model.
- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [d00f877]
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- 105a502: The diff of all decisions of two workspace models, in the entry `@procedures/access/workspaces`.
  
  - `decisionsOf` gives each decision of a model by its words, and `decisionDiff` gives the decisions that differ.
  - An engine as the second argument compares two versions of the package.
- Updated dependencies [105a502]
  - @procedures/client@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1

## 0.76.0

### Patch Changes

- 410ed5c: Read a stored catalog back, and refuse a table of a different program.
  
  - `catalogOfRows` of `@procedures/datastore/catalog` is the inverse of `catalogRows`. The procedure `datastore.catalog.fromRows` gives it as a typed call, and the right `tables.read` of an app permits it.
  - `readSqliteCatalog` of `@procedures/datastore/sqlite` gives the catalog that a datastore wrote in a SQLite file, and the names of the tables of others. It writes nothing, and it reads a file of an older version too.
  - `sqliteAdapter` has the option `foreign: "refuse"`. It stops an open or a change that needs the name of a table of a different program. The refusal is `FOREIGN_TABLE`. The default keeps the old behavior.
  - An adapter with `open: { readOnly: true }` makes no table. A file with old tables gives the refusal `OLD_DEFINITIONS`, and before, it gave a fault of SQLite.
- b111fc9: The packages use `@mark1russell7/collections` 0.13.3, and its functions in place of three local copies.
  
  - `@procedures/lib` finds a cycle of packages with `stronglyConnectedComponents`. The local copy of the algorithm of Tarjan is gone.
  - `@procedures/eventlog` and `@procedures/mongo` split a list with `chunk`.
  - `@procedures/collections-graph` has four new procedures: `componentHeights`, `cyclicComponents`, `reachableCompact` and `postorder`. `@procedures/collections` has `collections.partsOf`.
  - `defaultEq` of the library changed: `NaN` equals `NaN`, as in a native `Map`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- a631fca: The rights of an app, and the check of a call against them, have one home: the new entry `@procedures/access/app-rights`.
  
  - The entry has `APP_FAMILIES`, `APP_RIGHTS`, `rightOfProcedure`, `rightsOfCall`, `permitsProcedure`, `proceduresOfRights` and `exposeOfRights`. `@procedures/apps` exports them from there, and it has no copy.
  - `refusalOfCall` gives the reason why the rights do not permit a procedure, or undefined. A host gives the names of the procedures that it opens, and each other procedure is refused.
  - `rightsOfProcedures` gives the rights that a list of procedures needs. So a host gives only its procedure names, and has no map from a procedure to a right.
  - `readRights` gives the rights that only read, for a call that writes nothing.
  - The family `workflows` has the procedures of a host for its saved workflows. `workflows.list`, `workflows.read` and `workflows.readRun` need `workflows.read`. `workflows.save`, `workflows.remove` and `workflows.run` need `workflows.write`.
  - The browser can use the entry: it has no I/O.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. No release has the names that move.
- b1c6fae: A person who owns a workspace can define a role as a set of rights, change it and remove it. The guard has two new kinds of change, `role.set` and `role.remove`, and the people procedures have `role.set` and `role.remove`. The change needs `admin` and a passkey step-up in each workspace where the role applies. A person cannot define a role that gives their own role a new right, and a role that a member has does not go away. `changeWorkspaces` gives the workspaces of a change, and the event of a role change holds them. A patch, as the rule for 0.x gives for a new feature.
- 05a2b6a: Procedures for the keys and the files of a store, and queries over the files of a store that keeps no tables.
  
  - `datastore.key.scan`, `datastore.key.set` and `datastore.key.add` list keys by their start, write a key with a time limit, and count.
  - `datastore.bucket.read`, `put`, `versions`, `delete`, `restore` and `sweep` do the special operations of a bucket. The option `uploadsOf` lets a bucket take a complete upload of `@procedures/media`.
  - A query over the files of a folder or of a store with the S3 interface filters, sorts, counts and links in the core. Before, the store refused it.
  - The right `tables.read` of an app permits the reads of keys and buckets, and `tables.write` permits their writes.
  - `decodeBase64` of `@procedures/media` takes a text of more than 4 MiB. Before, it ran out of stack.
  
  A patch: new procedures and corrections, with no breaking change before 1.0.0.
- 311b893: One set of operations also for documents, with a bulk write and a stream as procedures.
  
  - `Datastore.data` and `Datastore.transact` take a container of documents. Each write of a document is its own commit, so a transaction of many documents is refused before the first write, with the reason.
  - `Documents.delete` and `StoreDocuments.delete` have the option `expectedVersion`. The capability `document-swap` holds it, and its contract test checks it.
  - The new procedure `datastore.data.stream` gives a container of any shape as a stream of pages. It asks the host for the right before each page.
  - The new procedure `datastore.data.writeMany` writes many records, and gives the count of the records that stay. `writeMany` has the option `onWritten`.
  - The rights `tables.read` and `tables.write` of an app permit the two new procedures.
  
  A patch: new functions and new options, before 1.0.0.
- 05a2b6a: The special definitions of an SQL store, a text in its own language, and an adapter of DuckDB.
  
  - The collection `features` of a catalog has the views, kept views, checks, generated columns, sequences, indexes, partitions, triggers and routines of an SQL store. `Datastore.features` reads them, and a change makes them.
  - The adapters of SQLite, Postgres, MySQL and MariaDB keep the features. A different store gives the reason in its capability list.
  - `Datastore.native` takes a text in the language of the store. A read has a session that the store holds to reads. A write needs the right of the host and a confirm text. The host gets a record of each run.
  - The new entry `@procedures/datastore/duckdb` keeps tables in DuckDB, and reads Parquet, CSV and JSON files as tables. The caller installs `@duckdb/node-api`.
  - The new procedures are `datastore.feature.list`, `datastore.native.read` and `datastore.native.write`. The right `tables.read` of an app permits the first one, and `tables.manage` permits the other two.
  - A speed gate holds the extra time of a read, a write and a page on SQLite and MongoDB.
  
  A minor: a breaking change before 1.0.0. The capability list has 13 new lines, so an adapter of a different package must add them.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1

## 0.74.0

### Minor Changes

- 1e99222: The entry `./workspaces` has custom roles. A model can have `memberRoles`. Each role is a name for a set of rights, in one workspace or in each workspace. A role can include other roles. The roles `owner`, `member` and `reader` are built in, and they keep their rights. A model with no `memberRoles` gives the same decisions as before.
  
  `modelProblems` refuses an unknown right and a loop of inclusions. It also refuses a member whose role does not apply in the workspace. The new functions are `rolesOf`, `roleApplies`, `roleRights`, `roleGives` and `roleProblems`. The new constant is `DEFAULT_ROLES`, and the new types are `Role` and `BuiltInRole`.
  
  Only a member with the role `owner` can change members and grants. A custom role with `admin` or `share` cannot confirm a change, so it cannot make an owner. In `peopleView`, `canAdmin` and `canShare` are true only for an owner. `explainRight` and `recordLists` use the rights of custom roles.
  
  A MINOR, as the rule for 0.x gives for a breaking change. The type `MemberRole` is the id of any role, and not only one of the three built-in names. Code that reads `ROLE_RIGHTS` with a `MemberRole` as its key must use `roleRights`.

### Patch Changes

- 333fc00: The changes of members and grants as typed records and as procedures.
  
  - The entry `@procedures/access/workspaces` gets `checkChange`, `applyChange`, `explainRight`, `peopleView` and `changeEvent`.
  - The guard needs `admin` for a member and `share` for a grant. It refuses a raise of the own role and a change with no passkey step-up of an owner.
  - The guard refuses a change that gives the model a new problem. Thus no change removes the last owner of a workspace.
  - The root entry gets `peopleProcedures`, the procedures `access.people.*` of a store that the host gives, and `createPeopleModule`, their module.
  - The procedure `explain` refuses a workspace that the caller does not read.
  - Each change is a span, a count, a duration and an event with its `traceparent`. A refusal is a log record.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 4395c07: Add pipelines of workspaces to the entry `./workspaces`. A pipeline has the stages of the work and the moves between them through a join. The new functions are `pipelineFindings`, `pipelineTable`, `pipelineMove`, `pipelinePlan` and `withPipelinePlan`. Add the procedures `access.pipeline.check`, `access.pipeline.plan` and `access.pipeline.move`, with the entries `./module` and `./register`.
- 333fc00: The add-on `@procedures/access/workspaces` has the policy of the scopes of single records.
  
  The new exports are `RECORD_POLICY`, `recordAccess`, `recordLists`, the scope helpers (`recordScope`, `homeOfScope`) and the state of a record grant (`recordGrantState`, `recordGrantWaitsFor`).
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

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3

## 0.71.2

### Patch Changes

- 957ce53: The add-on `@procedures/access/workspaces` has the join tree: sub-workspaces and one canonical join for each set of sides.
  
  - A workspace can name a `parent`. The parent gives no right: a child reaches another workspace only through its own grants.
  - `joinScope` gives the read set and the write set of a workspace from its grants. `joinSides` and `isJoin` give the sides and tell if a workspace is a join.
  - `joinTree` gives each join, each parent and each child, with the canonical join of each set of sides and a flag for a full join.
  - `modelProblems` adds `joinProblems`. It refuses a parent that is not a workspace and a loop of parents.
    It refuses a child grant that is wider than the scope of the parent, and a second top-level join of the same sides.
  - `joinNotes` tells about a canonical join that does not read and write each side. A note is not a problem, so a model with one directional join and no parent stays valid.
- @procedures/client@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5

## 0.70.4

### Patch Changes

- e98b2f5: The new entry `@procedures/access/workspaces` puts the model of workspaces on the engine. Each workspace is a scope with an access list. The checks tell who reads a record, who writes it, and how data moves between workspaces. The change adds an entry and changes no export, so it is a PATCH.
- @procedures/client@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [a87cdda]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1

## 0.47.0

### Patch Changes

- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0

## 0.35.1

### Patch Changes

- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0

## 0.34.0

### Patch Changes

- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6

## 0.27.5

### Patch Changes

- @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4

## 0.27.3

### Patch Changes

- @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0

## 0.14.1

### Patch Changes

- dc7a462: New: the rules of the rows of a served collection (roadmap CLI-41). Before, the collection procedures checked only the partition of a call. A right that depends on the document, for example a `when` condition of an access list, had no place in a read or a write. The new option `admission` of `createCollectionProcedures()` gives two rules. `admit` examines each row `{ id, value }` of each read, and it has the shape of `AdmitItem`. `guard` examines each write `{ op, id, doc, prev }` before the storage changes, and a refused write gets `FORBIDDEN` with the reason `write-not-allowed`. The procedures apply the two rules in one place, the view of the storage of each call (`admittedStorage()`). A refused row is absent from `get`, `has`, `getAll`, `entries`, `ids`, `size`, `getBatch`, `find` and `changes`, and a delta of `changes` puts its id in `deleted`. The change events with values apply `admit` for each subscriber. The context of a call has its invocation (`ctx.invocation`). `@procedures/access` gets `accessWriteGuard()`, and `accessAdmitItem()` gets the option `docOf`. Without the option `admission`, nothing changes.
- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2

## 0.12.1

### Patch Changes

- 0529a1b: New package `@procedures/access`: the rights of a principal on a scope. An access list has an owner and entries for `user:`, `email:`, `group:`, `signed-in` and `anyone`. The rights imply other rights, and a `when` condition over the document of a check needs an evaluator of the app.
  
  The rules of the app are a policy: the implicit rights, the parent of a scope, the fallback, more principal names and the superuser. `subjectOf` reads `ctx.principal`, and `accessAdmitItem` gives the output filter of a host.
- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
