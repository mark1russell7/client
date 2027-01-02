---
"@procedures/media": minor
---

This release has breaking changes.

- `$data` of a media document has at most 1000 levels of arrays and objects. A deeper document gives the issue `TOO_DEEP`, and `media.put` refuses it with `BAD_DOCUMENT`.
- `media.ref.read` and `media.ref.text` give `NOT_FOUND` for a file that the store waits for. Before, they gave `NOT_COMPLETE`, which told a reader that another person sends the file.

Migration of a document with more than 1000 levels: put the deep part in a file of the document, or give its objects ids and keep them in one flat object. A store still gives the deep documents that it has.

Migration of `NOT_COMPLETE`: where the code waits for a file on the code `NOT_COMPLETE` of a reference, read the progress from `media.status` with the owner token, or try again after `NOT_FOUND`. The code stays in the types for one release.

New, with no change of the default:

- The README gives the rule of the right to a file: the id of a file is the right to read it.
- The option `proof: "bytes"` of `mediaStore()` asks each new owner of a stored file for its bytes.
- A lost chunk and a damaged record give a `MediaStoreError` with the new code `DAMAGED`. Before, they gave an `Error` whose message told the folder of the store to the caller.
- The message of each error of a procedure is private: the spans and the log records have only the code.
- The text of a file has the value of each cell, the comments of a sheet and of a slide, and no deleted text of OpenDocument. A text that starts with `PK` is a text.
- `fileTextReader()` has the new options `maxWaiting` and `maxWaitingBytes`. A file over a limit gives `failed` at once.
- All the parts of an office document together have at most 128 MiB. A worker that does not start, or bytes that do not go to it, no longer stop the later files.
- The signal of an upload stops it at once, also while a call has no answer. `MediaCall` gets the signal as an optional third argument, and `limitCalls()` gives it to the request.
- An upload gets a new try after an answer that the network cut, and it goes on after a sweep of the store in the middle.
- `media.put` counts as a write of an open upload, so a sweep does not drop an upload that starts again.
- An open upload does not write its record again after `journal.clear()`. `MediaUploadJournal` has the optional step `update` for this.
- A second `uploadKept()` with the same name takes the owner token of the open upload. Another token gives the new code `OPEN_UPLOAD`.
- `keepUploadsGoing()` also tries an upload again that failed in the same page, and it goes on after an error of the journal.
- `copyMedia()` and `verifyMedia()` examine the records of the documents. A damaged record does not replace the good record of the second copy.
- An error of one file does not stop the copy. It is a problem with the new state `unreadable` and its code in `error`. Before, `copyMedia()` rejected. A problem has `file` or `document`, so `file` is now optional.

MINOR: breaking changes before 1.0.0.
