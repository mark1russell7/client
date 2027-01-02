/**
 * The media store over a blob store of `@mark1russell7/backup`: the entry `./store`. It operates in Node.js only.
 *
 * The store keeps each record as a ref of the blob store:
 *
 * - `media/docs/<name>`: the JSON of a document with the SHA-256 of its owner token (the format `media-owned/1`). The
 *   entry of each stored file has the state `pending`, because the state comes from the store at each read.
 * - `media/owned/<id>/<owner>/upload`: the JSON of a file that the store waits for from one owner. It has the size,
 *   the ranges of the parts and the instant of the last write. `<owner>` is the SHA-256 of the owner token, in hex.
 * - `media/owned/<id>/<owner>/parts/<start>`: the bytes of one part of a file from one owner, from the byte `start`.
 * - `media/files/<id>`: the JSON of a complete file: the record `StoredBytes` of backup, with the chunks in the blobs.
 *
 * Each owner sends the parts of a file to its own upload. Thus a bad chunk of one owner drops only the parts of that
 * owner. The first complete upload makes the file. Then the store drops the uploads of the file of each owner.
 *
 * A document of an earlier version of this store is the plain JSON of the document, with no owner. Its uploads are
 * `media/uploads/<id>` and `media/parts/<id>/<start>`. The store gives such a document and takes its chunks with no
 * token. A put of the name gives it an owner.
 *
 * The store keeps no owner token: only its SHA-256. A compare of two hashes takes the same time for each value.
 *
 * Workaround: backup has no partial write and no resumable write of a blob. Thus this store keeps the parts of a
 * file as refs until the last byte. Then it checks the SHA-256 of all the parts, and gives them to `putChunks` of
 * backup. A part is a ref, not a blob, so a drop after a bad hash removes no blob of another file. This workaround
 * ends when backup has a resumable write: then the parts go to it, and this file keeps only the records.
 *
 * A lock in the process for each id keeps the parts of parallel chunks. Two processes on one store do not share it.
 *
 * `dropDocument()` removes a document and the uploads of its owner that no other document waits for. `sweep()` removes each upload with no write for a
 * time, so an upload that a client left does not keep its parts. A host starts the sweep from a loop of its service.
 */

import { wallClock, type WallClock } from "@mark1russell7/algebra/clock";
import { putChunks, type BlobStore, type StoredBytes } from "@mark1russell7/backup";
import { isRecord } from "@mark1russell7/optional/read";
import { createSha256, sha256Hex } from "@mark1russell7/rigor-generators";
import { decodeBase64 } from "@mark1russell7/text/base64";
import { checkMediaDocument, isMediaId, MediaDocumentError, type MediaDocument, type MediaEntry } from "./document.js";
import {
  createOwnerToken,
  isMediaName,
  isOwnerToken,
  MAX_READ_BYTES,
  MediaStoreError,
  type CheckedMediaStore,
  type MediaChunkResult,
  type MediaDropResult,
  type MediaFileStatus,
  type MediaPutResult,
  type MediaReadResult,
  type MediaStatusResult,
  type MediaSweepResult,
} from "./media-store.js";
import { isByteRange, normalizeRanges, rangeBytes, type ByteRange } from "./ranges.js";
import { docRef, fileRef, jsonBytes, lockOf, parseJson, readStoredBytes, storedBytesOf, writeStoredBytes } from "./records.js";
import { MEDIA_ATTRIBUTES, observedMediaCall } from "./telemetry.js";
import { isStored, mediaIds, withPending, withReceived } from "./transfer.js";

/** The options of `mediaStore()`. */
export interface MediaStoreOptions {
  /** The size of the chunks of a complete file in the blob store. The default is `MAX_READ_BYTES`, 4 MiB: thus a read of a full file gets and checks each chunk one time. */
  readonly chunkBytes?: number | undefined;
  /** The clock of the instant of each write of an upload, for `sweep()`. The default is `wallClock()` of algebra. A test gives a fake clock. */
  readonly clock?: WallClock | undefined;
}

/** The record of a file that the store waits for. */
interface UploadRecord {
  readonly size: number;
  /** The ranges of the parts, one for each ref of a part. Two parts do not overlap. */
  readonly parts: readonly ByteRange[];
  /** The instant of the last write, in milliseconds from the epoch. A record of an earlier version of the store has none. */
  readonly at?: number | undefined;
  /** The names of the documents of the owner that wait for the file. A record of an earlier version of the store has none. */
  readonly documents?: readonly string[] | undefined;
}

/** The format of the JSON of an upload record. */
const UPLOAD_FORMAT = "media-upload/1";

/** The format of the JSON of a document with an owner. */
const OWNED_FORMAT = "media-owned/1";

/** The refs of the upload of one file: the ref of its record, and the prefix of the refs of its parts. */
interface Pool {
  readonly upload: string;
  readonly parts: string;
}

/** The prefixes of all uploads: of each owner, and with no owner. */
const OWNED_ROOT = "media/owned/";
const LEGACY_UPLOADS = "media/uploads/";
const LEGACY_PARTS = "media/parts/";
/** The ref of the upload of an owner or of a part of it. The groups are the id and the owner. */
const OWNED_REF = /^media\/owned\/([0-9a-f]{64})\/([0-9a-f]{64})\/(?:upload|parts\/\d+)$/;

/** The prefix of the uploads of a file of each owner. */
const ownedPrefix = (id: string): string => `${OWNED_ROOT}${id}/`;
/** The upload of a file of a document with no owner, from an earlier version of this store. */
const legacyPool = (id: string): Pool => ({ upload: `${LEGACY_UPLOADS}${id}`, parts: `${LEGACY_PARTS}${id}/` });
/** The upload of a file of one owner. `owner` is the SHA-256 of the owner token. */
const ownedPool = (id: string, owner: string): Pool => ({ upload: `${ownedPrefix(id)}${owner}/upload`, parts: `${ownedPrefix(id)}${owner}/parts/` });
/** The upload of a file of a document: the upload of its owner, or the upload with no owner. */
const poolOf = (id: string, owner: string | undefined): Pool => (owner === undefined ? legacyPool(id) : ownedPool(id, owner));
const partRef = (pool: Pool, start: number): string => `${pool.parts}${start}`;

const OWNER = /^[0-9a-f]{64}$/;

/** This function gives the SHA-256 of an owner token in hex: the owner of a document in the store. */
const ownerOf = (token: string): string => sha256Hex(token);

/** The hash that a compare uses when a call has no token or the store has no owner, so each compare takes the same time. */
const NO_OWNER = sha256Hex("media: no owner");

/**
 * This function compares two owners, each 64 hex characters, in a time that does not depend on their characters. The
 * loop reads each character and has no early exit.
 */
function sameOwner(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let at = 0; at < a.length; at += 1) difference |= a.charCodeAt(at) ^ b.charCodeAt(at);
  return difference === 0;
}

/** A document of the store, with the SHA-256 of its owner token. A document of an earlier version has no owner. */
interface StoredDocument {
  readonly owner: string | undefined;
  readonly value: unknown;
}

/** The id of the file of 0 bytes. */
const EMPTY_ID = sha256Hex(new Uint8Array(0));

function byStart(a: ByteRange, b: ByteRange): number {
  return a.start - b.start;
}

const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.every(isMediaName);

/** This function gives the upload record of some bytes, or `undefined` for bytes that are not such a record. */
function uploadRecordOf(bytes: Uint8Array): UploadRecord | undefined {
  let value: unknown;
  try {
    value = parseJson(bytes);
  } catch {
    return undefined;
  }
  if (!isRecord(value) || value["format"] !== UPLOAD_FORMAT) return undefined;
  const { size, parts, at, documents } = value;
  if (!Number.isSafeInteger(size) || !Array.isArray(parts) || !parts.every(isByteRange)) return undefined;
  return { size: size as number, parts, at: Number.isSafeInteger(at) ? (at as number) : undefined, documents: isNames(documents) ? documents : undefined };
}

/**
 * This function makes the media store over a blob store. A test gives a blob store over a temporary folder
 * (`blobStore(folderBytes(folder))`) or over the memory (`blobStore(memoryBytes())`).
 */
export function mediaStore(blobs: BlobStore, options: MediaStoreOptions = {}): CheckedMediaStore {
  const chunkBytes = options.chunkBytes ?? MAX_READ_BYTES;
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1) throw new RangeError(`mediaStore: chunkBytes is a safe integer of 1 or more, not ${String(chunkBytes)}`);
  const clock = options.clock ?? wallClock();
  const lock = lockOf(blobs);
  const refs = blobs.refs;

  const readJson = async (name: string): Promise<unknown> => {
    const bytes = await refs.get(name);
    return bytes === undefined ? undefined : parseJson(bytes);
  };

  const readFile = async (id: string): Promise<StoredBytes | undefined> => {
    const value = await readJson(fileRef(id));
    if (value === undefined) return undefined;
    const record = storedBytesOf(value, id);
    if (record === undefined) throw new Error(`The record ${fileRef(id)} on ${blobs.label} is not a record of stored bytes`);
    return record;
  };

  const readUpload = async (pool: Pool): Promise<UploadRecord | undefined> => {
    const bytes = await refs.get(pool.upload);
    if (bytes === undefined) return undefined;
    const upload = uploadRecordOf(bytes);
    if (upload === undefined) throw new Error(`The record ${pool.upload} on ${blobs.label} is not a record of an upload`);
    return upload;
  };

  const writeUpload = (pool: Pool, upload: UploadRecord): Promise<void> =>
    refs.put(pool.upload, jsonBytes({ format: UPLOAD_FORMAT, size: upload.size, parts: [...upload.parts].sort(byStart), at: clock.now(), documents: upload.documents }));

  /** This function reads a document and its owner. A plain document is from an earlier version: it has no owner. */
  const readDocument = async (name: string): Promise<StoredDocument | undefined> => {
    const value = await readJson(docRef(name));
    if (value === undefined) return undefined;
    if (isRecord(value) && value["format"] === OWNED_FORMAT) {
      const owner = value["owner"];
      if (typeof owner !== "string" || !OWNER.test(owner) || !("document" in value)) {
        throw new Error(`The record ${docRef(name)} on ${blobs.label} is not a record of a document with an owner`);
      }
      return { owner, value: value["document"] };
    }
    return { owner: undefined, value };
  };

  /**
   * This function tells if the token is the owner token of the document. A document with no owner takes each call. The
   * compare runs also for a missing document, so the time does not tell if the name exists.
   */
  const ownedBy = (stored: StoredDocument | undefined, token: string | undefined): stored is StoredDocument => {
    const same = sameOwner(stored?.owner ?? NO_OWNER, token === undefined ? NO_OWNER : ownerOf(token));
    if (stored === undefined) return false;
    return stored.owner === undefined || (same && token !== undefined);
  };

  /** This function tells if an owner waits for bytes of the file. */
  const hasOwnedUpload = async (id: string): Promise<boolean> => {
    for await (const name of refs.names(ownedPrefix(id))) if (name.endsWith("/upload")) return true;
    return false;
  };

  const sizeConflict = (id: string, upload: UploadRecord, entry: MediaEntry): MediaStoreError =>
    new MediaStoreError("SIZE_CONFLICT", `The store waits for ${upload.size} bytes of the file ${id}, not ${entry.size}`);

  const notOwner = (name: string): MediaStoreError =>
    new MediaStoreError("NOT_OWNER", `The store gives and changes the document ${name} only with its owner token`);

  const writeFile = (record: StoredBytes): Promise<void> => writeStoredBytes(blobs, record);

  /** This function removes each ref under the prefix, and gives the count of the refs. */
  const dropAll = async (prefix: string): Promise<number> => {
    const names: string[] = [];
    for await (const name of refs.names(prefix)) names.push(name);
    for (const name of names) await refs.delete(name);
    return names.length;
  };

  /** This function removes each part of an upload: the parts of the record, and each part that a crash left. */
  const dropParts = (pool: Pool): Promise<number> => dropAll(pool.parts);

  /** This function gives the pools of all uploads: each pool with a record or with a part, because a crash can leave parts. */
  const allPools = async (): Promise<Map<string, { readonly id: string; readonly pool: Pool }>> => {
    const pools = new Map<string, { readonly id: string; readonly pool: Pool }>();
    const add = (id: string, pool: Pool): void => void pools.set(pool.upload, { id, pool });
    for await (const name of refs.names(OWNED_ROOT)) {
      const match = OWNED_REF.exec(name);
      if (match !== null) add(match[1]!, ownedPool(match[1]!, match[2]!));
    }
    for (const prefix of [LEGACY_UPLOADS, LEGACY_PARTS]) {
      for await (const name of refs.names(prefix)) {
        const id = name.slice(prefix.length).split("/")[0]!;
        if (isMediaId(id)) add(id, legacyPool(id));
      }
    }
    return pools;
  };

  /** This function removes the uploads of a complete file: the upload of each owner and the upload with no owner. */
  const dropUploads = async (id: string): Promise<void> => {
    const legacy = legacyPool(id);
    await dropAll(ownedPrefix(id));
    await dropParts(legacy);
    await refs.delete(legacy.upload);
  };

  /**
   * This function asks for the record of a file and for each of its chunks. It gives the count of the chunks that the
   * blob store has, and a code for a file that is not complete. It stops at the first chunk that is not there.
   */
  const findFile = async (id: string): Promise<{ readonly code?: "NO_FILE" | "NOT_COMPLETE"; readonly chunks: number }> => {
    const record = await readStoredBytes(blobs, id);
    if (typeof record === "string") return { code: record === "missing" ? "NO_FILE" : "NOT_COMPLETE", chunks: 0 };
    let chunks = 0;
    for (const chunk of record.chunks) {
      if (!(await blobs.has(chunk.id))) return { code: "NOT_COMPLETE", chunks };
      chunks += 1;
    }
    return { chunks };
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
  const finish = async (id: string, pool: Pool, upload: UploadRecord): Promise<MediaChunkResult> => {
    const parts = [...upload.parts].sort(byStart);
    const hash = createSha256();
    const lost: ByteRange[] = [];
    for (const part of parts) {
      const bytes = await refs.get(partRef(pool, part.start));
      if (bytes === undefined || bytes.length !== part.end - part.start) lost.push(part);
      else hash.update(bytes);
    }
    if (lost.length > 0) {
      // A part that is not on the store goes out of the record, so the client sends it again.
      const kept = { ...upload, parts: parts.filter((part) => !lost.includes(part)) };
      await writeUpload(pool, kept);
      return partial(id, kept);
    }
    const reject = async (): Promise<never> => {
      await dropParts(pool);
      await writeUpload(pool, { ...upload, parts: [] });
      throw new MediaStoreError("BAD_HASH", `The ${upload.size} bytes of the file ${id} do not have the SHA-256 of its id. The store dropped them.`);
    };
    if (hash.digest() !== id) return reject();
    async function* source(): AsyncGenerator<Uint8Array> {
      for (const part of parts) {
        const bytes = await refs.get(partRef(pool, part.start));
        if (bytes === undefined) throw new MediaStoreError("BAD_CHUNK", `The part at ${part.start} of the file ${id} went from the store`);
        yield bytes;
      }
    }
    const stored = await putChunks(blobs, source(), chunkBytes);
    // A part that changed between the two reads gives a different hash: the blobs stay, and no record names them.
    if (stored.id !== id || stored.size !== upload.size) return reject();
    await writeFile(stored);
    await dropUploads(id);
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

  const requireId = (id: string): void => {
    if (!isMediaId(id)) throw new RangeError(`The id ${JSON.stringify(id)} is not a SHA-256 in 64 lowercase hex characters`);
  };

  /** This function gives a document with the state of each file in the store. The caller did the check of the access. */
  const statusOf = async (name: string, stored: StoredDocument): Promise<MediaStatusResult> => {
    let document = checkedDocument(stored.value);
    const files: MediaFileStatus[] = [];
    const missing: string[] = [];
    for (const id of mediaIds(document)) {
      const entry: MediaEntry = document.$media[id]!;
      let ranges: ByteRange[] = [];
      if (isStored(entry)) {
        let file = await readFile(id);
        const upload = file === undefined ? await readUpload(poolOf(id, stored.owner)) : undefined;
        // The end of an upload writes the record of the file, then removes the upload. A read between the two finds no upload.
        if (file === undefined && upload === undefined) file = await readFile(id);
        if (file !== undefined) {
          ranges = file.size === 0 ? [] : [{ start: 0, end: file.size }];
          document = withReceived(document, id, entry.size);
        } else {
          ranges = upload === undefined ? [] : normalizeRanges(upload.parts);
          // All bytes with no record of the file: the check of the hash did not end. The next chunk starts it again.
          if (rangeBytes(ranges) >= entry.size) ranges = [];
          missing.push(id);
          document = ranges.length === 0 ? withPending(document, id) : withReceived(document, id, rangeBytes(ranges));
        }
      }
      const now = document.$media[id]!;
      files.push({ id, path: now.path, type: now.type, size: now.size, state: now.state, received: isStored(now) ? rangeBytes(ranges) : 0, ranges });
    }
    return { name, document, files, missing };
  };

  return {
    async putDocument(name, value, token, options = {}) {
      requireName(name);
      if (token !== undefined && !isOwnerToken(token)) throw new RangeError("An owner token has 22 to 128 characters of A-Z a-z 0-9 _ -");
      const given = checkedDocument(value);
      // The lock of the name keeps the owner of a new document: two puts of one name in one process go in turn.
      return lock.run(`doc/${name}`, async () => {
        const before = await readDocument(name);
        if (before?.owner !== undefined && !ownedBy(before, token)) throw notOwner(name);
        const document = options.keep === true && before !== undefined ? checkedDocument(before.value) : given;
        const ids = mediaIds(document);
        // A name with no owner takes the token of the caller, so a new try after a lost answer has the same token.
        const kept = token ?? createOwnerToken();
        const owner = ownerOf(kept);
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
            const file = await readFile(id);
            if (file !== undefined && file.size !== entry.size) {
              throw new MediaStoreError("SIZE_CONFLICT", `The size of the file ${id} is not ${entry.size} bytes`);
            }
            const upload = await readUpload(ownedPool(id, owner));
            if (upload !== undefined && upload.size !== entry.size && upload.parts.length > 0) throw sizeConflict(id, upload, entry);
          }
        }
        const missing: string[] = [];
        let stored = document;
        for (const id of ids) {
          const entry = document.$media[id]!;
          if (!isStored(entry)) continue;
          stored = withPending(stored, id);
          const pool = ownedPool(id, owner);
          const has = await lock.run(id, async () => {
            if ((await readFile(id)) !== undefined) return true;
            if (entry.size === 0) {
              await writeFile(await putChunks(blobs, [], chunkBytes));
              return true;
            }
            const upload = await readUpload(pool);
            if (upload !== undefined && upload.size !== entry.size && upload.parts.length > 0) throw sizeConflict(id, upload, entry);
            // An upload with no part takes the size of this put, so a wrong first size does not stop the correct one.
            const documents = upload?.documents ?? [];
            if (upload === undefined || upload.size !== entry.size) await writeUpload(pool, { size: entry.size, parts: [], documents: [...new Set([...documents, name])] });
            // A record of an earlier version does not have the names of its documents, so it gets none here.
            else if (upload.documents !== undefined && !documents.includes(name)) await writeUpload(pool, { ...upload, documents: [...documents, name] });
            return false;
          });
          if (!has) missing.push(id);
        }
        // One write keeps the document and its owner, so a crash leaves the old record or the new record.
        await refs.put(docRef(name), jsonBytes({ format: OWNED_FORMAT, owner, document: stored }));
        return { name, missing, token: kept } satisfies MediaPutResult;
      });
    },

    async dropDocument(name, token) {
      requireName(name);
      let parts = 0;
      const drop = async (): Promise<MediaDropResult | undefined> => {
        const stored = await readDocument(name);
        if (!ownedBy(stored, token)) return undefined;
        const dropped: string[] = [];
        // A document with no owner shares its uploads with each other document with no owner: they stay for the sweep.
        const owner = stored.owner;
        const checked = owner === undefined ? undefined : checkMediaDocument(stored.value);
        if (owner !== undefined && checked?.tag === "ok") {
          const document = checked.value;
          for (const id of mediaIds(document)) {
            if (!isStored(document.$media[id]!)) continue;
            const pool = ownedPool(id, owner);
            await lock.run(id, async () => {
              const upload = await readUpload(pool);
              if (upload === undefined) return;
              const others = upload.documents?.filter((other) => other !== name) ?? [];
              // Another document of the owner waits for the file too, so its upload stays.
              if (others.length > 0) return writeUpload(pool, { ...upload, documents: others });
              parts += await dropParts(pool);
              await refs.delete(pool.upload);
              dropped.push(id);
            });
          }
        }
        // The uploads go first. Thus after a crash the document stays, and a second drop ends the work.
        await refs.delete(docRef(name));
        return { name, dropped };
      };
      const result = await observedMediaCall(
        "media.drop",
        {},
        () => lock.run(`doc/${name}`, drop),
        (answer) =>
          answer === undefined
            ? { outcome: "refused", attributes: { [MEDIA_ATTRIBUTES.code]: "NOT_OWNER" } }
            : { outcome: "ok", spanAttributes: { [MEDIA_ATTRIBUTES.uploads]: answer.dropped.length, [MEDIA_ATTRIBUTES.parts]: parts } },
      );
      if (result === undefined) throw notOwner(name);
      return result;
    },

    async sweep(olderThanMs) {
      if (!Number.isSafeInteger(olderThanMs) || olderThanMs < 0) throw new RangeError(`sweep: olderThanMs is a safe integer of 0 or more, not ${String(olderThanMs)}`);
      const cutoff = clock.now() - olderThanMs;
      let uploads = 0;
      let parts = 0;
      let stamped = 0;
      let damaged = 0;
      const run = async (): Promise<MediaSweepResult> => {
        for (const { id, pool } of (await allPools()).values()) {
          // The lock of the id keeps a chunk and a put of the file out during the drop.
          await lock.run(id, async () => {
            const bytes = await refs.get(pool.upload);
            const upload = bytes === undefined ? undefined : uploadRecordOf(bytes);
            if (bytes !== undefined && upload === undefined) {
              // No call can use such a record, and it stops each put and chunk of its owner. The next put makes a new one.
              damaged += 1;
              parts += await dropParts(pool);
              await refs.delete(pool.upload);
              return;
            }
            if (upload !== undefined && upload.at === undefined) {
              // A record of an earlier version has no time. It gets the current time, and the next sweeps measure from it.
              await writeUpload(pool, upload);
              stamped += 1;
              return;
            }
            if (upload?.at !== undefined && upload.at > cutoff) return;
            parts += await dropParts(pool);
            if (upload !== undefined) {
              await refs.delete(pool.upload);
              uploads += 1;
            }
          });
        }
        return { uploads, parts, stamped, ...(damaged === 0 ? {} : { damaged }) };
      };
      return observedMediaCall("media.sweep", {}, run, () => ({
        outcome: "ok",
        spanAttributes: { [MEDIA_ATTRIBUTES.uploads]: uploads, [MEDIA_ATTRIBUTES.parts]: parts, [MEDIA_ATTRIBUTES.damaged]: damaged },
      }));
    },

    async putChunk(id, offset, bytes, token) {
      requireId(id);
      return lock.run(id, async () => {
        const file = await readFile(id);
        if (file !== undefined) return complete(id, file.size);
        // The token selects the upload of its owner. A call with no token goes to the upload of a document with no owner.
        const pool = poolOf(id, token === undefined ? undefined : ownerOf(token));
        const upload = await readUpload(pool);
        if (upload === undefined) {
          throw new MediaStoreError("NOT_OWNER", `The store takes the bytes of the file ${id} only with the owner token of a document that waits for them`);
        }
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
          await refs.put(partRef(pool, offset), bytes);
          next = { ...upload, parts: [...upload.parts, range] };
          await writeUpload(pool, next);
        }
        return rangeBytes(next.parts) === next.size ? finish(id, pool, next) : partial(id, next);
      });
    },

    async status(name, token) {
      requireName(name);
      const stored = await readDocument(name);
      // A missing document and a wrong token give the same error, so the answer does not tell if the name exists.
      if (!ownedBy(stored, token)) throw notOwner(name);
      return statusOf(name, stored);
    },

    async open(name) {
      requireName(name);
      const stored = await readDocument(name);
      return stored === undefined ? undefined : statusOf(name, stored);
    },

    async has(id) {
      requireId(id);
      const { code } = await observedMediaCall(
        "media.has",
        {},
        () => findFile(id),
        ({ code, chunks }) => ({
          outcome: code === undefined ? "ok" : "refused",
          attributes: code === undefined ? {} : { [MEDIA_ATTRIBUTES.code]: code },
          spanAttributes: { [MEDIA_ATTRIBUTES.chunks]: chunks },
        }),
      );
      return code === undefined;
    },

    async read(id, offset = 0, length) {
      requireId(id);
      let file = await readFile(id);
      if (file === undefined) {
        const waits = (await readUpload(legacyPool(id))) !== undefined || (await hasOwnedUpload(id));
        // An upload can end after the first look: its file is there now, and its upload is not.
        file = await readFile(id);
        if (file === undefined && waits) throw new MediaStoreError("NOT_COMPLETE", `The store waits for bytes of the file ${id}, so a read of it is not possible yet`);
      }
      if (file === undefined) throw new MediaStoreError("NO_FILE", `The store has no bytes of the file ${id}`);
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
