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
- `readAppDoc` refuses a list, or the power lines, with more items than `APP_LIST_LIMIT` (1000). `diffApps` uses O(n log n) time and O(n) memory for a list of n items.
- `readAppChange` reads a change from data, with the path of the first bad field. `appChangeText` gives the words of a change for a person.
- The root field `$schema` is a single field. A `set` to `null` removes it.
- The procedures `apps.diff` and `apps.applyChanges` give the diff and the apply as typed calls. The family `apps` names them, with the right `apps.read`.
- The counter `apps.check.problems` counts each manifest that `apps.diff` and `apps.applyChanges` refuse with the code `manifest`, and a refused change with the code `change`.
- `APP_CHANGES` is the change algebra for the entry `/versions` of `@mark1russell7/coeval`.

A patch: the rule for 0.x gives a PATCH for a new feature. The entry and the procedures are new, and no released export changes.
