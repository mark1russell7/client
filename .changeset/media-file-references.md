---
"@procedures/media": patch
"@procedures/pages": patch
---

A file reference that any document can hold, and the read of the file through the document.

- A document of any type holds a stored file as the value `{ "$file": <id> }`, with the optional fields `type` and `name`. `findMediaRefs` examines each reference of a document, and `mediaRefAt` gives the reference at a JSON Pointer.
- The new option `holders` of `createMediaModule` gives a holder for each kind of document. With it, the module has the read procedure `media.ref.read` in place of `media.read`. A reader gets the bytes only through a document that references the file, with the rights of that document.
- Each call of `media.ref.read` gives a span, a point of `procedures.media.duration`, and a log record for a failure.
- `pages.change` refuses a bad file reference in the props or the rows of a block. `pageMediaHolder` of `@procedures/pages` gives the holder of the pages.

A patch: the rule for 0.x gives a PATCH for a new feature.
