---
"@procedures/media": patch
---

Many small repairs and additions of the media store, the uploads, the journals and the second copy.

New, and each option keeps the old behavior when it is absent:

- `addMediaAll` adds many files to a document with one check.
- `readAllMedia` gives the bytes of a file in parts, and `readMediaFile` reads a file of a document in each state.
- `isMediaStoreError` finds an error of the store, also from a second copy of the package.
- `media.put` takes `keep`: the store then keeps its own document and waits for the files again. The upload helper uses it.
- The copy takes `checks`: a budget of bytes for the files that a round checks again.
- `dropDocument` and `sweep` give a span and a point of the duration, and a failed upload has its counts.
- `MediaHookCall` is the type of a call of the hook `before`. The name `MediaCall` of the root entry is deprecated.
- A journal of open uploads can have `get(name)`.

Changed rules:

- `mediaStore()` stores a new file in chunks of 4 MiB in place of 8 MiB, so a read gets each chunk one time. Stored files stay as they are.
- A put can correct the size of a file while the upload has no part. A wrong size of a complete file gives `SIZE_CONFLICT`.
- A drop of a document keeps an upload that another document of the owner waits for.
- A sweep removes an upload whose record it cannot read, and gives the count in `damaged`.
- An error of `onProgress` ends the upload. A fault of one file ends the waits of the other files.
- `mediaRefValue` throws for a wrong id, type or name. `limitCalls` and `fileTextReader` throw for an option out of its range.
- The IndexedDB journal removes a record that it cannot read after 7 days, or when the record has no time.
- A file of 0 bytes is `complete` in `withReceived`.
- An error code that the package does not know is `_OTHER` in the metrics. The span and the log record have the code.
