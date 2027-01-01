---
"@procedures/media": patch
---

The entry `./upload` has `createCallLimit()`: a time limit for each call of an upload. A browser has none, so a call with no answer stopped an upload with no word.

- A call at its limit ends with a `MediaCallTimeout`. `uploadMedia()` makes a new try, and it sends only the missing bytes again.
- The limit of a chunk or a status starts at 60 seconds and doubles up to 240 seconds. Each other call has at least 150 seconds. The limits and the clock are options.
- The counter `procedures.media.upload.timeouts` counts these calls by procedure. Each one is a WARN log record in the trace of the upload.

PATCH: new exports, before 1.0.0. An upload that does not use the function operates as before.
