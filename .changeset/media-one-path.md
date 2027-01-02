---
"@procedures/media": patch
---

`addMedia` replaces a file at a path, as its doc says, and it loses no bytes.

- When the path holds a different file, that file leaves the document. Before, the call threw a `MediaDocumentError`.
- A second path for the same bytes throws a `RangeError` that names the first path. Before, the call dropped the embedded bytes or the URL with no error.
- A file that is added again at its path keeps its state, its bytes and its URL.
- The new function `removeMedia(document, id)` takes a file out of a document. In an array, it also moves the paths of the files after it.

PATCH: a repair and a new export, before 1.0.0.
