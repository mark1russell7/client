---
"@procedures/optional-read": patch
---

A new package: `@procedures/optional-read` gives the typed reads of the entry `/read` of `@mark1russell7/optional` 1.7.0 as procedures, in the namespace `optional.read`.

- The generator of `@procedures/compiler` writes each procedure from the types of the entry. Each procedure is pure: it reads nothing and writes nothing.
- A read, for example `optional.read.textOf`, gives the value of the correct type, or `null`. A decoder, for example `optional.read.decodeText`, gives a `Result` with the path of the bad field.
- The functions that give a decoder or take a reader have no procedure. `wraps.unwrapped.json` names each with its kind.
- The wraps check gives a call to the wrap with the longest namespace. Thus a call of `optional.read` counts for this package, not for `@procedures/optional`.

A patch, as the rule for 0.x gives for a new feature.
