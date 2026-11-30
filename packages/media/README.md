# @procedures/media

Media documents: a small JSON record first, and its files after it.

A media document has two parts. `$data` is the record of the app. `$media` is the table of its files.

```json
{
  "$media": {
    "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08": {
      "path": "/photos/0",
      "type": "image/jpeg",
      "size": 48213,
      "sha256": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
      "state": "pending"
    }
  },
  "$data": { "title": "Shelf 3", "photos": ["9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"] }
}
```

- The key of each entry is the id of the file: the SHA-256 of its bytes, as 64 lowercase hex characters.
- `path` is a JSON Pointer (RFC 6901) into `$data`. At that pointer, `$data` holds the id.
- `state` is `pending`, `partial`, `complete`, `embedded` or `linked`.
- A `partial` entry has `received`, an `embedded` entry has `base64`, and a `linked` entry has `url`.

Because the id is the hash of the bytes, an upload is idempotent. A reader can show the record before its files are complete.

## The steps of an upload

1. The client adds each file with `addMedia`. The function puts the id at the path in `$data`.
2. The client sends the small document from `stripMedia`. The server stores it at once.
3. The server answers with `missingIds`: the files that its store does not have.
4. The client sends each missing file in the chunks of `planChunks`. After a cut, the plan has only the chunks that did not arrive.
5. The server sets the count of each file with `withReceived`.

A small file can stay in the document (`embedMedia`), or it can be at a URL (`linkMedia`).

## The check

`checkMediaDocument` examines an unknown value. It gives `ok(document)`, or `err(issues)` with each problem and its JSON Pointer. `assertMediaDocument` throws a `MediaDocumentError` instead.

## The procedures

A host gives a store to `createMediaModule()`. The entry `./store` makes a store over a blob store of `@mark1russell7/backup`.

```ts
import { blobStore, folderBytes } from "@mark1russell7/backup";
import { createRegistry } from "@procedures/client";
import { createMediaModule } from "@procedures/media";
import { mediaStore } from "@procedures/media/store";

const registry = createRegistry(createMediaModule({ store: mediaStore(blobStore(folderBytes(folder))) }));
```

| Procedure | Input | Output |
| --- | --- | --- |
| `media.put` | `name`, `document` | the ids of the files that the store does not have |
| `media.want` | `name` | the ids of the files that the store does not have |
| `media.chunk` | `id`, `offset`, `base64` | the state of the file: `partial` or `complete`, and its ranges |
| `media.status` | `name` | the document with the state of each file, and the ranges of each file |

- The store keeps the document at once. The state of each file comes from the store, not from the client.
- Chunks go in parallel and in any order. A chunk that the store has changes nothing. A chunk that overlaps a part of the store is refused.
- After a cut, the client gets the ranges from `media.status` and sends only the chunks of `planChunks(size, chunkSize, ranges)`.
- After the last byte, the store checks the SHA-256 of the file. A wrong hash refuses the file, drops its bytes and makes it `pending` again.
- A chunk has 1 byte to 4 MiB. Over HTTP, the default limit of a body is 1 MiB, so send chunks of 512 KiB or fewer.
- Each error of the store is a `MediaStoreError` with a code: `NO_DOCUMENT`, `NO_UPLOAD`, `BAD_DOCUMENT`, `BAD_HASH`, `BAD_CHUNK` or `SIZE_CONFLICT`.
- The procedures are not MCP tools. `mediaModule` has no store, so it has no procedures.

## Limits of this version

- The core has no hash. The caller gives the SHA-256 of each file. The store checks it.
- Backup has no resumable write. Until it has one, the store keeps the parts of a file as refs, and gives them to `putChunks` after the check of the hash.
- A lock in the process keeps the parallel chunks of one file. Two processes on one store do not share it.
- The root entry and `./module` have no Node.js import, so a browser can use them. The browser check of the repository holds this (`client.browser` in `package.json`). Only `./store` imports backup.
