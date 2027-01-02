---
"@procedures/collections": minor
"@procedures/compiler": minor
---

The procedures `collections.*` refuse a wrong option, limit their work, and give no private state of a collection.

- **Breaking:** a wrong name of an option is an error. Before, the procedure ignored it. No procedure takes `initialCapacity`.
- **Breaking:** `range`, `rangeTo`, `keysBetween` and `planChunks` make 100,000 items at most. The functions of `@mark1russell7/collections` have no limit.
- **Breaking:** `jsonValue` of `@procedures/compiler` gives the list of the items of an iterable instance, and the result of `toJSON`. It throws an `OUTPUT_VALIDATION_ERROR` for another instance that has methods. Before, it gave the private fields of the instance.
- `hashMap`, `linkedHashMap` and `treeMap` make a copy of a map. Before, a handle of a map gave a `TypeError`.
- The overlay of a manifest has the fields `closedOptions` and `omittedOptions`, and the field `note` of a function.
- The contract suite of a storage tests more: copies in a delta and in a conflict, unusual ids, wrong patches, the origin of each write, and preconditions outside a batch. Its random cases have fixed seeds.

MINOR of each package: a breaking change before 1.0.0.
