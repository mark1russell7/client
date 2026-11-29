---
"@procedures/media": patch
---

`@procedures/media` has the upload procedures of media documents (MD1 step 3). A host gives a store to `createMediaModule({ store })`.

- `media.put` checks a document and keeps it at once. It gives the ids of the files whose bytes the store does not have.
- `media.want` gives the ids of the files of a stored document that the store does not have.
- `media.chunk` keeps the bytes of one file at an offset, as base64 text. Chunks go in parallel and in any order. After a cut, the client sends only the missing ranges. After the last byte, the store checks the SHA-256 of the file. A wrong hash refuses the file and drops its bytes.
- `media.status` gives a stored document with the state of each file from the store, and the ranges of the bytes that it has.
- The new entry `./store` has `mediaStore(blobs)`: the store over a blob store of `@mark1russell7/backup` (a folder, the memory or the S3 API). A complete file is a record of chunks of backup.
- Backup has no resumable write. Until it has one, the store keeps the parts of a file as refs, and gives them to `putChunks` after the check of the hash.
- Each procedure declares its effects on the resource `media`. The procedures are not MCP tools, and `mediaModule` with no store has no procedures.
- The root and `./module` stay browser entries. Only `./store` imports backup.

The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. `registerMediaProcedures` gets an optional second parameter, and no export changes.
