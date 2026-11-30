# @procedures/media

## 0.68.19

### Patch Changes

- bc8bd4f: `@procedures/media` has the upload procedures of media documents (MD1 step 3). A host gives a store to `createMediaModule({ store })`.
  
  - `media.put` checks a document and keeps it at once. It gives the ids of the files whose bytes the store does not have.
  - `media.want` gives the ids of the files of a stored document that the store does not have.
  - `media.chunk` keeps the bytes of one file at an offset, as base64 text. Chunks go in parallel and in any order. After a cut, the client sends only the missing ranges. After the last byte, the store checks the SHA-256 of the file. A wrong hash refuses the file and drops its bytes.
  - `media.status` gives a stored document with the state of each file from the store, and the ranges of the bytes that it has.
  - The new entry `./store` has `mediaStore(blobs)`: the store over a blob store of `@mark1russell7/backup` (a folder, the memory or the S3 API). A complete file is a record of chunks of backup.
  - Backup has no resumable write. Until it has one, the store keeps the parts of a file as refs, and gives them to `putChunks` after the check of the hash.
  - Each procedure declares its effects on the resource `media`. The procedures are not MCP tools, and `mediaModule` with no store has no procedures.
  - The root and `./module` stay browser entries. Only `./store` imports backup.
  
  The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. `registerMediaProcedures` gets an optional second parameter, and no export changes.
- f9cccef: `@procedures/media` can read a stored file, and has an upload helper for a client.
  
  - `media.read {id, offset?, length?}` gives a range of the bytes of a complete file as base64 text, at most 4 MiB in one call. Its effects are a read of the store. A file that is not complete gives `NOT_COMPLETE`, an unknown id gives `NO_FILE`, and a range past the end gives `BAD_RANGE`.
  - `MediaStore` has the optional method `read(id, offset?, length?)`. A store without it gets no `media.read`. `mediaStore(blobs)` gives a `ReadableMediaStore`, and it reads only the blob chunks of the range. The root exports `MAX_READ_BYTES` and the types `MediaReadResult` and `ReadableMediaStore`.
  - The new entry `./upload` has `uploadMedia(call, {name, document, bytesOf, chunkBytes?, parallel?, tries?, signal?, onProgress?})`. It operates in a browser and in Node.js. `call` is a function that calls a procedure, so the helper has no transport.
  - The helper sends the document, then the missing ranges of each file, several files in parallel. After a cut, it waits for a backoff of `@mark1russell7/service/backoff`, reads `media.status` and sends only the missing ranges. A wrong SHA-256 stops the upload with a `MediaUploadError` with the code `BAD_HASH`, with no new try.
  - The package depends on `@mark1russell7/service` for the backoff and the clock. These two entries operate in a browser.
  
  The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The method `read` is optional, so a host with its own `MediaStore` changes nothing. The type `MediaStoreErrorCode` gets three codes.
- @procedures/client@0.68.19
  - @procedures/fs@0.68.19
  - @procedures/json@0.68.19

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
