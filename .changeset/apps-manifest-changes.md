---
"@procedures/apps": patch
---

The changes of an `app/1` manifest, in the new entry `@procedures/apps/changes`.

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
