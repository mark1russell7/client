---
"@procedures/collections": minor
---

Repairs of the storage in memory, the overlay, the undo log, the contract suite and the README.

- `valuesEqual` compares only own fields, and it reads a hole of an array as `undefined`. So it gives one answer for the two orders of its inputs.
- `InMemoryStorage` gives each observer the batches in the order of the writes, also when an observer writes. `getChangesSince(version)` reads only the writes after the version. The iterators copy only the values that a loop reads, and they visit the ids at the call.
- `InMemoryStorage` refuses a `maxTombstones` that is not a whole number of 0 or more, with a `RangeError`. `getMetadata()` gives only `type` and `size`, because the storage cannot measure its memory.
- The overlay reads a field with the value `undefined` as a missing field. `copyAsPatch` gives a `TypeError` for a copy that no patch can say. The new function `stackRuleProblems` names the mistakes of overlay rules, and the new field `unresolvedWrite` of a stack names its write targets with no layer.
- `UndoLog` gives each of its writes the origin `"undo"`, and the new option `origin` gives another one. It refuses a `cap` that is not a whole number of 1 or more, or `Infinity`. The new field `storedNull` of a change writes a stored `null` back.
- The contract suite has two new cases for `observe()` and the new factory `createWithObserverErrors`. A selector, an option or a patch that is wrong for each item must give a `TypeError` or the code `VALIDATION_ERROR`. The preconditions also test the events, the delta and a missing id. Each skip names the missing method or factory.
- The package root also exports the integer ranges, `semaphore`, `rwLock`, `lruMemo`, `partsOf`, `uniqueKeys` and the removal channel of `@mark1russell7/collections`, with their types.
- The procedures take and give `Infinity`, `-Infinity` and `NaN` as texts. Before, an output with such a number was an error.
- Each example of the README for this package has real names, and a test runs it.

Migration:

- A wrong `cap` or `maxTombstones` is an error. Give a whole number in the range, or `Infinity`.
- Do you read `stats.memoryUsage` of `InMemoryStorage`? Before, it was 100 bytes for each item, and not a measure. Use `size`.
- An iterator of `InMemoryStorage` does not visit an item that you add during the iteration. Call it again for the new items.
- Do you give a deleted copy, or a field name with a dot, to `copyAsPatch`? Use `mergeCopies`.
- A storage of your own can fail the stricter contract suite. Reject a wrong query with a `TypeError`.

MINOR: behavior that a caller can see changes, before 1.0.0.
