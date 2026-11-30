---
"@procedures/media": patch
---

`@procedures/media` can read a stored file, and has an upload helper for a client.

- `media.read {id, offset?, length?}` gives a range of the bytes of a complete file as base64 text, at most 4 MiB in one call. Its effects are a read of the store. A file that is not complete gives `NOT_COMPLETE`, an unknown id gives `NO_FILE`, and a range past the end gives `BAD_RANGE`.
- `MediaStore` has the optional method `read(id, offset?, length?)`. A store without it gets no `media.read`. `mediaStore(blobs)` gives a `ReadableMediaStore`, and it reads only the blob chunks of the range. The root exports `MAX_READ_BYTES` and the types `MediaReadResult` and `ReadableMediaStore`.
- The new entry `./upload` has `uploadMedia(call, {name, document, bytesOf, chunkBytes?, parallel?, tries?, signal?, onProgress?})`. It operates in a browser and in Node.js. `call` is a function that calls a procedure, so the helper has no transport.
- The helper sends the document, then the missing ranges of each file, several files in parallel. After a cut, it waits for a backoff of `@mark1russell7/service/backoff`, reads `media.status` and sends only the missing ranges. A wrong SHA-256 stops the upload with a `MediaUploadError` with the code `BAD_HASH`, with no new try.
- The package depends on `@mark1russell7/service` for the backoff and the clock. These two entries operate in a browser.

The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The method `read` is optional, so a host with its own `MediaStore` changes nothing. The type `MediaStoreErrorCode` gets three codes.
