---
"@procedures/apps": patch
---

The changes of an `app/1` manifest, in the new entry `@procedures/apps/changes`.

- `AppChange` is a typed change: `set`, `add`, `remove`, `edit` or `rename`. Each change holds the value before it and the value after it.
- `applyAppChanges` applies the changes in order. A change that does not fit gives a problem with the JSON Pointer of the change.
- `inverseOf` gives the changes that undo a list of changes. `diffApps` gives the changes from one manifest to another.
- A rename of a shape, an operation or a role also renames each reference to it, also in the power lines.
- Each power line and the list `rights` is a single field. A `set` changes the whole line, and `null` is an absent line.
- `emptyApp` is the manifest before version 1. `readAppDoc` reads a manifest from data. `appChangeText` gives the words of a change for a person.
- `APP_CHANGES` is the change algebra for the entry `/versions` of `@mark1russell7/coeval`.

A patch: the rule for 0.x gives a PATCH for a new feature. The entry is new, and no export changes.
