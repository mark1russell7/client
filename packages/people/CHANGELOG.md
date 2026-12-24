# @procedures/people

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
