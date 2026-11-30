/**
 * The media store over a blob store of `@mark1russell7/backup`: the entry `./store`. It operates in Node.js only.
 *
 * The store keeps each record as a ref of the blob store:
 *
 * - `media/docs/<name>`: the JSON of a document. The entry of each stored file has the state `pending`, because the
 *   state comes from the store at each read.
 * - `media/uploads/<id>`: the JSON of a file that the store waits for: its size and the ranges of its parts.
 * - `media/parts/<id>/<start>`: the bytes of one part of a file, from the byte `start`.
 * - `media/files/<id>`: the JSON of a complete file: the record `StoredBytes` of backup, with the chunks in the blobs.
 *
 * Workaround: backup has no partial write and no resumable write of a blob. Thus this store keeps the parts of a
 * file as refs until the last byte. Then it checks the SHA-256 of all the parts, and gives them to `putChunks` of
 * backup. A part is a ref, not a blob, so a drop after a bad hash removes no blob of another file. This workaround
 * ends when backup has a resumable write: then the parts go to it, and this file keeps only the records.
 *
 * A lock in the process for each id keeps the parts of parallel chunks. Two processes on one store do not share it.
 */

import { DEFAULT_CHUNK_BYTES, putChunks, type BlobStore, type ChunkRef, type StoredBytes } from "@mark1russell7/backup";
import { isRecord } from "@mark1russell7/optional/read";
import { createSha256, sha256Hex } from "@mark1russell7/rigor-generators";
import { KeyedLock } from "@procedures/fs/files";
import { decodeBase64 } from "./base64.js";
import { checkMediaDocument, isMediaId, MediaDocumentError, type MediaDocument, type MediaEntry } from "./document.js";
import {
  isMediaName,
  MAX_READ_BYTES,
  MediaStoreError,
  type MediaChunkResult,
  type MediaFileStatus,
  type MediaPutResult,
  type MediaReadResult,
  type MediaStatusResult,
  type ReadableMediaStore,
} from "./media-store.js";
import { isByteRange, normalizeRanges, rangeBytes, type ByteRange } from "./ranges.js";
import { isStored, mediaIds, withReceived } from "./transfer.js";
import { utf8Bytes, utf8Text } from "./web.js";

/** The options of `mediaStore()`. */
export interface MediaStoreOptions {
  /** The size of the chunks of a complete file in the blob store. The default is `DEFAULT_CHUNK_BYTES` of backup, 8 MiB. */
  readonly chunkBytes?: number | undefined;
}

/** The record of a file that the store waits for. */
interface UploadRecord {
  readonly size: number;
  /** The ranges of the parts, one for each ref of a part. Two parts do not overlap. */
  readonly parts: readonly ByteRange[];
}

/** The format of the JSON of an upload record. */
const UPLOAD_FORMAT = "media-upload/1";

const docRef = (name: string): string => `media/docs/${name}`;
const uploadRef = (id: string): string => `media/uploads/${id}`;
const partPrefix = (id: string): string => `media/parts/${id}/`;
const partRef = (id: string, start: number): string => `${partPrefix(id)}${start}`;
const fileRef = (id: string): string => `media/files/${id}`;

/** The id of the file of 0 bytes. */
const EMPTY_ID = sha256Hex(new Uint8Array(0));

/** The locks of each blob store, so two media stores on one blob store in one process share their locks. */
const LOCKS = new WeakMap<BlobStore, KeyedLock>();

function lockOf(blobs: BlobStore): KeyedLock {
  let lock = LOCKS.get(blobs);
  if (lock === undefined) {
    lock = new KeyedLock();
    LOCKS.set(blobs, lock);
  }
  return lock;
}

function jsonBytes(value: unknown): Uint8Array {
  return utf8Bytes(JSON.stringify(value));
}

function byStart(a: ByteRange, b: ByteRange): number {
  return a.start - b.start;
}

/**
 * This function makes the media store over a blob store. A test gives a blob store over a temporary folder
 * (`blobStore(folderBytes(folder))`) or over the memory (`blobStore(memoryBytes())`).
 */
export function mediaStore(blobs: BlobStore, options: MediaStoreOptions = {}): ReadableMediaStore {
  const chunkBytes = options.chunkBytes ?? DEFAULT_CHUNK_BYTES;
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1) throw new RangeError(`mediaStore: chunkBytes is a safe integer of 1 or more, not ${String(chunkBytes)}`);
  const lock = lockOf(blobs);
  const refs = blobs.refs;

  const readJson = async (name: string): Promise<unknown> => {
    const bytes = await refs.get(name);
    return bytes === undefined ? undefined : (JSON.parse(utf8Text(bytes)) as unknown);
  };

  const readFile = async (id: string): Promise<StoredBytes | undefined> => {
    const value = await readJson(fileRef(id));
    if (value === undefined) return undefined;
    if (!isRecord(value) || value["id"] !== id || !Number.isSafeInteger(value["size"]) || !Array.isArray(value["chunks"])) {
      throw new Error(`The record ${fileRef(id)} on ${blobs.label} is not a record of stored bytes`);
    }
    return value as unknown as StoredBytes;
  };

  const readUpload = async (id: string): Promise<UploadRecord | undefined> => {
    const value = await readJson(uploadRef(id));
    if (value === undefined) return undefined;
    if (!isRecord(value) || value["format"] !== UPLOAD_FORMAT || !Number.isSafeInteger(value["size"]) || !Array.isArray(value["parts"]) || !value["parts"].every(isByteRange)) {
      throw new Error(`The record ${uploadRef(id)} on ${blobs.label} is not a record of an upload`);
    }
    return { size: value["size"] as number, parts: value["parts"] as ByteRange[] };
  };

  const writeUpload = (id: string, upload: UploadRecord): Promise<void> =>
    refs.put(uploadRef(id), jsonBytes({ format: UPLOAD_FORMAT, size: upload.size, parts: [...upload.parts].sort(byStart) }));

  const writeFile = async (record: StoredBytes): Promise<void> => {
    const chunks: ChunkRef[] = record.chunks.map((chunk) => ({ id: chunk.id, size: chunk.size }));
    await refs.put(fileRef(record.id), jsonBytes({ id: record.id, size: record.size, chunks }));
  };

  /** This function removes each part of the file: the parts of the record, and each part that a crash left. */
  const dropParts = async (id: string): Promise<void> => {
    const names: string[] = [];
    for await (const name of refs.names(partPrefix(id))) names.push(name);
    for (const name of names) await refs.delete(name);
  };

  const partial = (id: string, upload: UploadRecord): MediaChunkResult => {
    const ranges = normalizeRanges(upload.parts);
    return { id, size: upload.size, state: "partial", received: rangeBytes(ranges), ranges };
  };

  const complete = (id: string, size: number): MediaChunkResult => ({
    id,
    size,
    state: "complete",
    received: size,
    ranges: size === 0 ? [] : [{ start: 0, end: size }],
  });

  /**
   * This function ends an upload with all its bytes. It checks the SHA-256 of the parts before a write of a blob.
   * A bad hash drops the parts, and the file is `pending` again.
   */
  const finish = async (id: string, upload: UploadRecord): Promise<MediaChunkResult> => {
    const parts = [...upload.parts].sort(byStart);
    const hash = createSha256();
    const lost: ByteRange[] = [];
    for (const part of parts) {
      const bytes = await refs.get(partRef(id, part.start));
      if (bytes === undefined || bytes.length !== part.end - part.start) lost.push(part);
      else hash.update(bytes);
    }
    if (lost.length > 0) {
      // A part that is not on the store goes out of the record, so the client sends it again.
      const kept = { size: upload.size, parts: parts.filter((part) => !lost.includes(part)) };
      await writeUpload(id, kept);
      return partial(id, kept);
    }
    const reject = async (): Promise<never> => {
      await dropParts(id);
      await writeUpload(id, { size: upload.size, parts: [] });
      throw new MediaStoreError("BAD_HASH", `The ${upload.size} bytes of the file ${id} do not have the SHA-256 of its id. The store dropped them.`);
    };
    if (hash.digest() !== id) return reject();
    async function* source(): AsyncGenerator<Uint8Array> {
      for (const part of parts) {
        const bytes = await refs.get(partRef(id, part.start));
        if (bytes === undefined) throw new MediaStoreError("BAD_CHUNK", `The part at ${part.start} of the file ${id} went from the store`);
        yield bytes;
      }
    }
    const stored = await putChunks(blobs, source(), chunkBytes);
    // A part that changed between the two reads gives a different hash: the blobs stay, and no record names them.
    if (stored.id !== id || stored.size !== upload.size) return reject();
    await writeFile(stored);
    await dropParts(id);
    await refs.delete(uploadRef(id));
    return complete(id, upload.size);
  };

  const checkedDocument = (value: unknown): MediaDocument => {
    const checked = checkMediaDocument(value);
    if (checked.tag === "err") {
      const cause = new MediaDocumentError(checked.error);
      throw new MediaStoreError("BAD_DOCUMENT", cause.message, { cause });
    }
    return checked.value;
  };

  const requireName = (name: string): void => {
    if (!isMediaName(name)) throw new RangeError(`The name ${JSON.stringify(name)} is not a name of a document: 1 to 200 characters of A-Z a-z 0-9 . _ + -`);
  };

  return {
    async putDocument(name, value) {
      requireName(name);
      const document = checkedDocument(value);
      const ids = mediaIds(document);
      // The checks come before each write, so a refused document changes nothing.
      for (const id of ids) {
        const entry = document.$media[id]!;
        if (entry.state === "embedded" && sha256Hex(decodeBase64(entry.base64)!) !== id) {
          throw new MediaStoreError("BAD_HASH", `The embedded bytes of the file ${id} do not have the SHA-256 of its id`);
        }
        if (isStored(entry) && entry.size === 0 && id !== EMPTY_ID) {
          throw new MediaStoreError("BAD_HASH", `The file ${id} has 0 bytes, but the SHA-256 of 0 bytes is ${EMPTY_ID}`);
        }
        if (isStored(entry)) {
          const upload = await readUpload(id);
          if (upload !== undefined && upload.size !== entry.size) {
            throw new MediaStoreError("SIZE_CONFLICT", `The store waits for ${upload.size} bytes of the file ${id}, not ${entry.size}`);
          }
        }
      }
      const missing: string[] = [];
      let stored = document;
      for (const id of ids) {
        const entry = document.$media[id]!;
        if (!isStored(entry)) continue;
        stored = withReceived(stored, id, 0);
        const has = await lock.run(id, async () => {
          if ((await readFile(id)) !== undefined) return true;
          if (entry.size === 0) {
            await writeFile(await putChunks(blobs, [], chunkBytes));
            return true;
          }
          const upload = await readUpload(id);
          if (upload === undefined) await writeUpload(id, { size: entry.size, parts: [] });
          else if (upload.size !== entry.size) throw new MediaStoreError("SIZE_CONFLICT", `The store waits for ${upload.size} bytes of the file ${id}, not ${entry.size}`);
          return false;
        });
        if (!has) missing.push(id);
      }
      await refs.put(docRef(name), jsonBytes(stored));
      return { name, missing } satisfies MediaPutResult;
    },

    async putChunk(id, offset, bytes) {
      if (!isMediaId(id)) throw new RangeError(`The id ${JSON.stringify(id)} is not a SHA-256 in 64 lowercase hex characters`);
      return lock.run(id, async () => {
        const file = await readFile(id);
        if (file !== undefined) return complete(id, file.size);
        const upload = await readUpload(id);
        if (upload === undefined) throw new MediaStoreError("NO_UPLOAD", `No document of the store names the file ${id}. Put a document with the file first.`);
        const end = offset + bytes.length;
        if (!Number.isSafeInteger(offset) || offset < 0 || bytes.length === 0 || end > upload.size) {
          throw new MediaStoreError("BAD_CHUNK", `A chunk of the file ${id} has 1 byte or more, from ${offset} to at most ${upload.size}, not ${bytes.length} bytes`);
        }
        const range = { start: offset, end };
        const ranges = normalizeRanges(upload.parts);
        const covered = ranges.some((have) => have.start <= range.start && range.end <= have.end);
        let next = upload;
        if (!covered) {
          // A chunk that the store has is a new try after a cut: it changes nothing. A part overlap is refused.
          if (upload.parts.some((part) => part.start < range.end && range.start < part.end)) {
            throw new MediaStoreError("BAD_CHUNK", `The chunk from ${range.start} to ${range.end} of the file ${id} overlaps bytes that the store has: ${JSON.stringify(ranges)}`);
          }
          // The bytes go first, then the record. After a crash between them, a part that no record names stays until the drop.
          await refs.put(partRef(id, offset), bytes);
          next = { size: upload.size, parts: [...upload.parts, range] };
          await writeUpload(id, next);
        }
        return rangeBytes(next.parts) === next.size ? finish(id, next) : partial(id, next);
      });
    },

    async status(name) {
      requireName(name);
      const value = await readJson(docRef(name));
      if (value === undefined) throw new MediaStoreError("NO_DOCUMENT", `The store has no document with the name ${name}`);
      let document = checkedDocument(value);
      const files: MediaFileStatus[] = [];
      const missing: string[] = [];
      for (const id of mediaIds(document)) {
        const entry: MediaEntry = document.$media[id]!;
        let ranges: ByteRange[] = [];
        if (isStored(entry)) {
          const file = await readFile(id);
          if (file !== undefined) {
            ranges = file.size === 0 ? [] : [{ start: 0, end: file.size }];
            // A record of the file makes it complete, also with 0 bytes: withReceived gives pending for a count of 0.
            const { path, type, size, sha256 } = entry;
            document = { $media: { ...document.$media, [id]: { path, type, size, sha256, state: "complete" } }, $data: document.$data };
          } else {
            const upload = await readUpload(id);
            ranges = upload === undefined ? [] : normalizeRanges(upload.parts);
            // All bytes with no record of the file: the check of the hash did not end. The next chunk starts it again.
            if (rangeBytes(ranges) >= entry.size) ranges = [];
            missing.push(id);
            document = withReceived(document, id, rangeBytes(ranges));
          }
        }
        const now = document.$media[id]!;
        files.push({ id, path: now.path, type: now.type, size: now.size, state: now.state, received: isStored(now) ? rangeBytes(ranges) : 0, ranges });
      }
      return { name, document, files, missing } satisfies MediaStatusResult;
    },

    async read(id, offset = 0, length) {
      if (!isMediaId(id)) throw new RangeError(`The id ${JSON.stringify(id)} is not a SHA-256 in 64 lowercase hex characters`);
      const file = await readFile(id);
      if (file === undefined) {
        if ((await readUpload(id)) !== undefined) throw new MediaStoreError("NOT_COMPLETE", `The store waits for bytes of the file ${id}, so a read of it is not possible yet`);
        throw new MediaStoreError("NO_FILE", `The store has no bytes of the file ${id}`);
      }
      if (!Number.isSafeInteger(offset) || offset < 0 || offset > file.size) {
        throw new MediaStoreError("BAD_RANGE", `A read of the file ${id} starts from 0 to ${file.size}, not ${offset}`);
      }
      const count = length ?? Math.min(file.size - offset, MAX_READ_BYTES);
      if (!Number.isSafeInteger(count) || count < 0 || count > MAX_READ_BYTES || offset + count > file.size) {
        throw new MediaStoreError("BAD_RANGE", `A read of the file ${id} from ${offset} has 0 to ${Math.min(file.size - offset, MAX_READ_BYTES)} bytes, not ${String(length)}`);
      }
      const end = offset + count;
      const bytes = new Uint8Array(count);
      let at = 0;
      // Only the chunks that overlap the range are read. The blob store checks the SHA-256 of each chunk.
      for (const chunk of file.chunks) {
        const start = at;
        at += chunk.size;
        if (at <= offset || start >= end) continue;
        const blob = await blobs.get(chunk.id);
        if (blob === undefined || blob.length !== chunk.size) throw new Error(`The chunk ${chunk.id} of the file ${id} is not on ${blobs.label}`);
        const from = Math.max(offset, start);
        const to = Math.min(end, at);
        bytes.set(blob.subarray(from - start, to - start), from - offset);
      }
      return { id, size: file.size, offset, bytes } satisfies MediaReadResult;
    },
  };
}
