---
"@procedures/media": minor
---

This release has breaking changes.

- `$data` of a media document has at most 1000 levels of arrays and objects. A deeper document gives the issue `TOO_DEEP`, and `media.put` refuses it with `BAD_DOCUMENT`.
- `media.ref.read` and `media.ref.text` give `NOT_FOUND` for a file that the store waits for. Before, they gave `NOT_COMPLETE`, which told a reader that another person sends the file.

Migration: where the code waits for a file on the code `NOT_COMPLETE` of a reference, read the progress from `media.status` with the owner token, or try again after `NOT_FOUND`. The code stays in the types for one release.

New, with no change of the default:

- The README gives the rule of the right to a file: the id of a file is the right to read it.
- The option `proof: "bytes"` of `mediaStore()` asks each new owner of a stored file for its bytes.

MINOR: two refusals that a caller can see, before 1.0.0.
