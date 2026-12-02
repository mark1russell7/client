---
"@procedures/media": patch
---

A host of media documents for many users gets two new parts: its own rules, and the drop of old uploads.

- `mediaProcedures(store, { before })` and `createMediaModule({ store, before })` take the hook `before(ctx, call)`. It runs before each call, with the context of the call (its metadata and its path) and the call (the procedure and its input). A throw refuses the call before the store. A host checks its own rules here, for example the caller of `media.put`.
- `mediaStore()` gives a `ManagedMediaStore`, with two new methods. `dropDocument(name, token)` removes a document and the uploads of its owner. The bytes of complete files stay. `sweep(olderThanMs)` removes each upload with no write for that time, and the parts that a crash left with no upload.
- The record of each upload keeps the instant of its last write. The new option `clock` of `mediaStore()` gives the clock (a `WallClock` of `@mark1russell7/algebra`). A sweep gives the current time to a record of an earlier version, and measures from it.
