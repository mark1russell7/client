# @procedures/media

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/json@0.68.18

## 0.68.17

### Patch Changes

- 5953130: A new package, `@procedures/media`: the pure core of media documents. A media document is a small JSON record (`$data`) with a table of its files (`$media`).
  
  - Each file has an id (the SHA-256 of its bytes), a JSON Pointer into `$data`, a type, a size and a state: `pending`, `partial`, `complete`, `embedded` or `linked`.
  - `checkMediaDocument` gives each problem of a document with its path. `assertMediaDocument` throws a `MediaDocumentError`.
  - `addMedia`, `embedMedia`, `linkMedia`, `withReceived`, `missingIds` and `stripMedia` change a document and plan the files that a store must get.
  - `planChunks`, `missingRanges`, `addRange` and `normalizeRanges` plan the transfer of a file in byte ranges, so a transfer continues after a cut.
  - `encodeBase64` and `decodeBase64` accept only the canonical text of RFC 4648. These two functions move to `@mark1russell7/text` later.
  - The root entry has no Node.js import, and `client.browser` names it for the browser check. The package has no procedures yet.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package changes no other package.
- 4c88cbe: The package is public again after its first publish (0.68.15). The release workflow publishes it from now on, with provenance.
- @procedures/client@0.68.17
  - @procedures/json@0.68.17
