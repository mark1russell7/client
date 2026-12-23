---
"@procedures/media": patch
---

The new entry `@procedures/media/text` gives the text of a stored file: a PDF, an office document, a web page or a text file.

- `fileTextReader()` reads each file in a worker thread with a limit of time and memory. A bad file stops only the worker.
- A host gives the reader in the new option `texts`. The module then has `media.text`, or `media.ref.text` for a host with `holders`.
- A text has the same read rule as the bytes of its file.
- Each call gives a span and a point of `procedures.media.duration` with the state of the text.
- `unpdf` is an optional peer. With no `unpdf`, a PDF gives the state `none`.

A patch: the rule for 0.x gives a PATCH for a new feature.
