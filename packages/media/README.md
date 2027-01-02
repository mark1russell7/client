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

`$data` has at most 1000 levels of arrays and objects (`MAX_DOCUMENT_DEPTH`). A deeper document gives the issue `TOO_DEEP`. Thus one small request cannot use the memory of the host. A store still gives a deeper document of an earlier version to its owner, but a new put of it needs a flatter document.

## File references in other documents

A document of any type can hold a stored file: a page, a board, a comment, a table row or a message. It holds a reference value at any place of its JSON:

```json
{ "$file": "<the SHA-256 of the bytes>", "type": "image/png", "name": "map.png" }
```

- The fields `type` and `name` are optional. A reference value has no other field.
- `findMediaRefs(document)` examines each reference value of a document. It gives each reference with its JSON Pointer, or each problem with its JSON Pointer.
- Each document type uses this one check. Thus a reference has the same form in each app.
- `mediaRefAt(document, path)` gives the reference at a JSON Pointer, or `undefined`.
- The id is the SHA-256 of the bytes. When two documents reference one file, the store keeps one copy.
- An app sends the bytes with the upload of a media document. When the store has the file, `media.put` gives no missing id, and the app sends no byte.

### The read through a holding document

A host gives a holder for each kind of document in the option `holders`. A holder gives a document for the caller of a call, with the rights of that document type, or `undefined`.

```ts
createMediaModule({
  store,
  holders: {
    page: pageMediaHolder(pages),
    board: (id, ctx) => boardFor(id, ctx.principal),
  },
});
```

- With `holders`, the module has the procedure `media.ref.read` and no `media.read`. A reader gets the bytes of a file only through a document that references the file.
- `media.ref.read` takes the kind and the id of the document, the JSON Pointer of the reference, and an optional range. The option `file` names the file that the caller expects.
- Each reason with no bytes gives the one answer `NOT_FOUND`. The reasons are an unknown kind, no document, no right, no reference at the path, another file there, or no complete file in the store.
- Thus the answer does not tell if a document exists, or if another person sends the file at this time. An app shows the progress of an upload from `media.status`, with the owner token.
- A range outside the file gives `BAD_RANGE`.
- `media.ref.read` is a read procedure with the flag `page`, so a page can start it.
- Each call gives a span `media.ref.read` and a point of the histogram `procedures.media.duration`, with the kind of the document and the outcome. A failure gives a log record with the trace context. No signal holds an id, a path or a byte.

### The right to a file

The rule is this: the id of a file is the right to read the file. The id is the SHA-256 of the bytes, so a person gets it only from a document or from the bytes.

- A caller who reads a document with the id gets the bytes, also when another person sent them.
- A new document with the id of a stored file gets the file at once, and its owner sends no byte.
- Thus keep the ids out of logs and public links. A person who lost the right to a page can still use an id from it.

A host with a stronger rule does these three steps:

1. Give `mediaStore()` the option `proof: "bytes"`. Then each new owner sends all the bytes of a stored file one time. Until then, the file is not complete for that owner.
   - A linked file gives no proof, because nobody showed its bytes.
   - The first call with the option reads each document one time. An owner keeps its right to the files that are complete then, also for its later documents.
   - A document with an error in that step asks its owner for the bytes again. The span `media.proof` and a log record have the error.
   - `sweep()` removes the proof of an owner that has no document with the file. A document with an error stops this step, and the span `media.proof.sweep` has the error.
2. Give `createMediaModule()` the option `holders`. Without it, `media.read` and `media.text` give a file to each caller with its id, also with the proof.
3. At the write of a holding document, compare `referencedIds` of the old and the new document. Accept a new id only when `media.status` of the author gives it as `complete`. Or accept it when the author can read another document with it.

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
| `media.put` | `name`, `document`, `token` | the ids of the files that the store does not have, and the owner token |
| `media.want` | `name`, `token` | the ids of the files that the store does not have |
| `media.chunk` | `id`, `offset`, `base64`, `token` | the state of the file: `partial` or `complete`, and its ranges |
| `media.status` | `name`, `token` | the document with the state of each file, and the ranges of each file |
| `media.read` | `id`, `offset`, `length` | a range of the bytes of a complete file as base64 text, at most 4 MiB |
| `media.ref.read` | `kind`, `holder`, `path`, `file`, `offset`, `length` | a range of the bytes of a file that a document references, with the rights of that document. Only a host with `holders` has it |
| `media.text` | `id`, `name` | the text of a complete file. Only a host with `texts` and no `holders` has it |
| `media.ref.text` | `kind`, `holder`, `path`, `file` | the text of a file that a document references, with the rights of that document. Only a host with `texts` and `holders` has it |

- The store keeps the document at once. The state of each file comes from the store, not from the client.
- Chunks go in parallel and in any order. A chunk that the store has changes nothing. A chunk that overlaps a part of the store is refused.
- After a cut, the client gets the ranges from `media.status` and sends only the chunks of `planChunks(size, chunkSize, ranges)`.
- After the last byte, the store checks the SHA-256 of the file. A wrong hash refuses the file, drops its bytes and makes it `pending` again.
- A chunk has 1 byte to 4 MiB. Over HTTP, the default limit of a body is 1 MiB, so send chunks of 512 KiB or fewer.
- `media.read` gives the bytes of a complete file. Without `length`, it gives the bytes to the end, at most 4 MiB.
- The method `read` of a `MediaStore` is optional. A store without it gets no `media.read`. The store of `./store` has it.
- The store of `./store` is a `CheckedMediaStore`. Its method `open(name)` gives the answer of `status` with no token. It is for a host that did its own check of the access, and no procedure uses it.
- Its method `has(id)` tells if the store has the record and each chunk of a complete file. It reads no chunk. It also operates over a byte store that only reads, for example a snapshot of a backup. No procedure uses it.
- Each call of `has` gives a span `media.has` and a point of the histogram `procedures.media.duration`. A file that is not complete has the code `NO_FILE` or `NOT_COMPLETE`. An error of the store gives a log record with the trace context. No signal holds an id.
- Each error of the store is a `MediaStoreError` with a code: `NOT_OWNER`, `BAD_DOCUMENT`, `BAD_HASH`, `BAD_CHUNK`, `SIZE_CONFLICT`, `NO_FILE`, `NOT_COMPLETE`, `BAD_RANGE` or `DAMAGED`. A host with its own store can also give `NO_DOCUMENT` and `NO_UPLOAD`.
- `DAMAGED` tells that a record or a chunk of the store is missing or not correct. Its message has no path of the store. Only the `cause` in the process of the host has it.
- The message of an error goes to the caller only. The spans and the log records of the call have only its code.
- The procedures are not MCP tools. `mediaModule` has no store, so it has no procedures.

## The text of a file

The entry `./text` reads the text of a stored file in Node.js, for a search or a sort. It uses no model and no OCR.

```ts
import { fileTextReader } from "@procedures/media/text";

createMediaModule({ store, texts: { read: fileTextReader() } });
```

| File | Text |
| --- | --- |
| PDF | The text layer, with the optional peer `unpdf`. A scan has no text layer: use `@procedures/ocr` |
| Word, PowerPoint, Excel, OpenDocument | The paragraphs, slides, notes, cells and comments, with no deleted text. A cell gives its stored value, so a date of Excel is a number |
| Web page, SVG | The text with no tags |
| Other text | UTF-8, UTF-16 with a mark, or windows-1252 for `.txt`, `.csv`, `.tsv`, `.md` and `.log` |

- The state of a text is `ready`, `none` (no text to read) or `failed`. The states `none` and `failed` have the cause in `why`.
- The name of the file gives the kind of an office document. A file with no extension shows its kind by its parts.
- `fileTextReader()` reads one file at a time in a worker thread. A file over the limit of time (60 seconds) or heap (768 MiB) stops only the worker.
- The limit of the heap does not hold for the bytes outside the heap, for example the large streams of a PDF file. For a hard limit, run the host of the reader in its own process.
- A part of an office document has at most 64 MiB, and all the parts together have at most 128 MiB. A document over a limit gives `failed`.
- At most 100 files and 256 MiB wait for the worker. One more file gives `failed` at once, so the caller can try again later.
- The worker ends after 15 seconds with no file. The options `limitMs`, `idleMs`, `memoryMb`, `maxWaiting`, `maxWaitingBytes` and `maxChars` change the limits.
- `texts.maxBytes` is the most bytes of a file that a call reads. The default is 64 MiB.
- A text has the same read rule as the bytes of its file. With `holders`, only `media.ref.text` gives a text.
- Each call gives a span and a point of `procedures.media.duration` with the state of the text. No signal holds a name or a word of a file.

## The owner token

The owner token binds each upload to its owner. A name of a document is not a secret: it can be in logs, links and shared pages.

- `media.put` gives the owner token. For a new name, the store takes the token of the caller, or makes 32 random bytes in hex.
- `media.chunk`, `media.status` and `media.want` need the token of the document. A put that replaces the document needs it too.
- A wrong or missing token gives `NOT_OWNER`. An unknown name gives the same error, so the answer does not tell if a name exists.
- The store keeps only the SHA-256 of a token. The compare of two hashes takes the same time for each value.
- Each owner has its own upload of a file. A bad chunk of one owner drops only the parts of that owner.
- The first complete upload of a file makes the file for each document that names it. With `proof: "bytes"`, each owner sends its own bytes.
- `media.read` needs no token. The host guards `media.read`, for example with the access rules of its documents.
- A document of an earlier version has no owner. It takes calls with no token until its next put, which gives it an owner.

## The rules of a host, and old uploads

A host gives its own rules to the hook `before(ctx, call)` of `createMediaModule()`. The hook runs before each call.

```ts
const store = mediaStore(blobStore(folderBytes(folder)));
createMediaModule({
  store,
  before(ctx, call) {
    if (call.procedure === "put" && !mayUpload(ctx.metadata)) throw new Error("This caller cannot upload");
  },
});
```

- `ctx` is the context of the call: its metadata (the caller) and its path. `call` has the procedure and its input.
- A throw refuses the call. The store changes nothing.
- `dropDocument(name, token)` of the store removes a document and the uploads of its owner. The bytes of complete files stay, because other documents can name them.
- `sweep(olderThanMs)` removes each upload with no write for that time, and the parts that a crash left. A host starts it from a loop of its service.
- After a sweep, the store waits for no bytes of that file. The client puts its document again to resume.
- The option `clock` of `mediaStore()` gives the clock of the time of each write. A test gives `fakeWallClock()` of `@mark1russell7/algebra/clock`.

## The upload helper of a client

The entry `./upload` has `uploadMedia(call, options)`. It operates in a browser and in Node.js. `call` starts a procedure: the helper has no transport.

```ts
import { uploadMedia } from "@procedures/media/upload";

const call = (path: readonly string[], input: unknown, signal?: AbortSignal) => client.call([...path], input, { signal });
const bytesOf = async (id: string, range: { start: number; end: number }) =>
  new Uint8Array(await fileOf(id).slice(range.start, range.end).arrayBuffer());
const result = await uploadMedia(call, { name: "shelf-3", document, bytesOf, parallel: 3, signal });
```

1. The helper sends the document with `media.put` and an owner token. Each later call sends the same token.
2. It reads the ranges of the store with `media.status`, and sends only the missing chunks with `media.chunk`.
3. Several files go in parallel (`parallel`, default 3). The chunks of one file go in order (`chunkBytes`, default 512 KiB).
4. After a cut, it waits for a backoff of `@mark1russell7/service/backoff`, reads `media.status` again and sends only the missing ranges.
5. A wrong SHA-256 stops the upload with a `MediaUploadError` with the code `BAD_HASH`. The helper does not send the same bytes again.

- A step has 5 tries in a row (`tries`). An accepted chunk starts the count again.
- `isRetryableUploadError` tells which errors get a new try. A refusal, for example `SIZE_CONFLICT` or `FORBIDDEN`, gets no new try.
- `signal` stops the upload at once, also in a wait and while a call has no answer. `call` gets the signal as its third argument, so `fetch` can stop too.
- An answer with a wrong form, for example a cut body, gets a new try.
- When the store swept the upload in the middle, the helper puts the document again one time and goes on.
- `onProgress` gets the state of a file after each chunk.
- The helper makes the token with `createOwnerToken()`, and the result gives it. To resume in a new process, make the token first, keep it secret, and give it as `token`.
- While the browser has no network, a failed step waits for the network and does not count as a try. The option `network` replaces the network state of the browser.
- Each upload gives a span `media.upload`, a point of the histogram `procedures.media.upload.duration` and a count of `procedures.media.upload.bytes`. A failure gives a log record with the trace context. No signal holds a name, an id or a token.

### A time limit for each call

A browser puts no time limit on a call. On a phone that changes its network, a call can get no answer and no error. `limitCalls()` ends such a call, and `uploadMedia()` then sends the same bytes again.

```ts
import { limitCalls, uploadMedia } from "@procedures/media/upload";

const call = limitCalls((path, input, signal: AbortSignal) => send(path, input, signal));
await uploadMedia(call, { name: "shelf-3", document, bytesOf });
```

- `send` is a function of the host. It gives the signal to `fetch`. Use one `call` for all the uploads of a page.
- The limit of a chunk and of a status starts at 60 seconds (`firstMs`). Each lost call doubles it. Thus a slow network sends its chunk at a later try.
- The longest limit is 240 seconds (`maxMs`) for each open chunk, because these chunks share the network. Three files at the same time have at most 720 seconds.
- A chunk that ends in less than `firstMs` puts the first limit back, when it is as large as the largest lost chunk.
- The first limit is for chunks of 512 KiB. For larger chunks (`chunkBytes`), give a longer `firstMs` and `maxMs`.
- Each other call has at least 150 seconds (`otherMs`).
- A call at its limit fails with a `MediaCallTimeout`, and `isRetryableUploadError` gives true for it.
- Each such call is a point of the counter `procedures.media.upload.timeouts`, with its procedure in `rpc.method`. It also gives a WARN log record in the trace of the upload.

### An upload that goes on after a reload

The entry `./resume` keeps each open upload in IndexedDB: its name, its owner token, its document and its files. It operates in a browser.

```ts
import { indexedDbUploadJournal, keepUploadsGoing, uploadKept } from "@procedures/media/resume";

const journal = indexedDbUploadJournal();
const going = keepUploadsGoing(call, { journal, onResumed: show });
await uploadKept(call, { journal, name: "shelf-3", document, files: [{ id, source: file }] });
```

1. `uploadKept` writes the upload in the journal before its first call. It removes the upload from the journal at the end.
2. `keepUploadsGoing` goes on with the open uploads when the page loads and when the network is back. While an upload stays open, it tries again after 60 seconds (`againMs`). It also does this for an `uploadKept` of the page with the same `journal` object.
3. A new page asks `media.status` for the ranges of the store, and sends only the missing chunks. It does not send the document again, so a newer document stays.

- `source` is a `File`, a `Blob` or a file handle of the browser. IndexedDB keeps a copy of a `File`, and only a reference with a handle.
- After a reload, a browser can ask for the permission of a file handle again. The upload then has the state `open` with the code `NO_BYTES`. Call `resume()` after the permission.
- Two tabs do not send one upload at the same time. The lock is the Web Locks API, and `uploadKept` gives the code `BUSY` when another tab has it.
- A second `uploadKept` with the name of an open upload takes the owner token of that upload. Another `token` gives the code `OPEN_UPLOAD`, and the record stays.
- A refusal that stays, for example `NOT_OWNER`, removes the upload from the journal. A cut or an ended session keeps it. An upload that is older than 7 days (`maxAgeMs`) goes away.
- A chunk that is on its way at the instant of the reload can go again. The store takes it one time.
- When the journal fails, the upload goes on, and its result has `kept: false`.
- The journal holds owner tokens. Stop the signal of the uploads and call `journal.clear()` at a sign-out, and use one `database` name for each person.

### The open uploads of a host with its own protocol

The entry `./shelf` keeps the open uploads of a page that sends the files itself, for example in parts to a cloud store. It sends nothing.

```ts
import { uploadShelf } from "@procedures/media/shelf";

const shelf = uploadShelf({ database: "my-app-uploads" });
await shelf?.save({ name, token, to: { message: "m1" }, at: Date.now(), files });
await shelf?.addPart({ name, sha256, part: 0, etag, upload: uploadId });
```

- A new page reads `names()` and `get(name)`. The answer has the files with their bytes, and the ETag of each part that the store has.
- `hold(name, run)` waits for the lock of the upload. Two tabs do not send one upload at the same time.
- While an upload is on the shelf, the local storage has an item with the name of the database. A page with no such item does not need this module.
- `save` gives false when the device has no room. The upload then goes on, and a reload ends it. Each failure is a log record.
- The function gives undefined in a browser with no IndexedDB, no local storage or no Web Locks.
- The shelf holds owner tokens and files. At a sign-out, delete the database and the item with its name.

### The id of a file, with no large read

The document needs the id of each file before the upload. `mediaIdOf(read, options)` of the same entry gives it. The helper reads the file in parts of 512 KiB, so it holds one part and not the file.

```ts
import { mediaIdOf } from "@procedures/media/upload";

const id = await mediaIdOf(
  async ({ start, end }) => new Uint8Array(await file.slice(start, end).arrayBuffer()),
  { size: file.size, signal, onProgress: (hashed) => show(hashed / file.size) },
);
```

- `crypto.subtle.digest` of a browser takes the whole file at once. Use it only for a small file.
- `chunkBytes` sets the size of a part, from 1 byte to 4 MiB. A part with a wrong number of bytes causes a `RangeError`.

## The second copy of the store

The entry `./copy` keeps a second copy of the files and the documents on a second blob store of `@mark1russell7/backup`. It operates in Node.js only. The host gives the two blob stores, with their folders or keys.

```ts
import { blobStore, folderBytes } from "@mark1russell7/backup";
import { createMediaCopyModule, mediaCopyLoop } from "@procedures/media/copy";

const first = blobStore(folderBytes(folder));
const second = blobStore(folderBytes(otherDisk));
const operator = createMediaCopyModule({ first, second, before: requireOperator });
const loop = mediaCopyLoop(first, second, { record });
loop.start();
```

| Procedure | Function | Work |
| --- | --- | --- |
| `media.copy` | `runMediaCopy` | copies the files that the second store does not have and the changed documents, then checks the two copies |
| `media.verify` | `verifyMedia` | reads each chunk of each file in both copies, and checks the SHA-256 of each chunk and of each file. It writes nothing |
| `media.repair` | `repairMedia` | writes the lost and bad files of one copy (`first` or `second`) from the other copy |

- The copy writes the chunks of a file first, then its record. After a stop, the next round goes on.
- The check gives each problem with its copy, its file or document, its chunk and its state: `missing`, `bad` or `unreadable`.
- An error of the store for one file, for example `EIO`, gives the state `unreadable`. The round goes on with the other files and documents.
- A damaged record of a document in the first store does not go to the second copy. The good record stays there, and the round has a problem.
- A copy does not repair a file that the second store has a record of. Thus each round fails until a person starts `media.repair`.
- `mediaCopyLoop` starts one round each 24 hours (`interval`), with a time limit of 6 hours (`timeout`). A round with a problem fails with a `MediaCopyError` with the code `COPY_BROKEN`.
- With `strict: true`, `media.copy` and `media.verify` give the same error. A scheduled program uses it. Without it, the answer has `ok: false` and the first 100 problems.
- `media.verify` also finds a file that completed after the last copy. The check of a round examines only the files that its copy saw.
- The procedures are for the operator of the store. `createMediaModule()` does not have them, and the hook `before` refuses each other caller.
- To restore, give the second store to `mediaStore()`, or copy it to a new empty store with `copyMedia(second, empty)`.
- The copy has the proofs of a store with `proof: "bytes"`. Thus each owner keeps its right after a restore.
- Each step gives a span, a point of the histogram `procedures.media.copy.duration` and, for a problem, a log record. No signal holds an id or a name.

The copy has these limits:

- It does not copy the bytes of an open upload. The document of that upload has the state `pending` in the second copy, and the client sends the bytes again.
- A document that goes from the first store stays in the second copy.
- `media.verify` does not examine the proofs of a store with `proof: "bytes"`. Without its proof, an owner sends the bytes again.
- When the two stores lose the record of a file, the check does not know the file.

## Limits of this version

- The core entry has no hash. The caller gives the SHA-256 of each file, for example from `mediaIdOf`. The store checks it.
- Backup has no resumable write. Until it has one, the store keeps the parts of a file as refs, and gives them to `putChunks` after the check of the hash.
- A lock in the process keeps the parallel chunks of one file. Two processes on one store do not share it.
- The root entry and `./module` have no Node.js import, so a browser can use them. The browser check of the repository holds this (`client.browser` in `package.json`). Only `./store` and `./copy` import backup.
