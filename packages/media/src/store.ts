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
 * With the option `proof: "bytes"`, two more records keep the right of an owner to a file:
 *
 * - The record of a document has the field `owes`: the ids of the files whose bytes its owner did not send.
 * - `media/proved/<id>/<owner>`: an empty ref. The owner sent all the bytes of the file.
 *
 * `copyMedia()` copies both records, so the right stays after a restore. `sweep()` removes the proof of an owner that has
 * no document with the file.
 *
 * A document from before the option has no `owes`. The first call of a store with the option writes the field in each
 * such document: the files that are not complete at that time. Then the ref `media/proof` tells that this step is done.
 * A put of a store without the option removes that ref, because its documents have no `owes`. A document that the step
 * cannot read keeps no right: its owner sends the bytes.
 *
 * A lock in the process for each id keeps the parts of parallel chunks. Two processes on one store do not share it.
 *
 * `dropDocument()` removes a document and the uploads of its owner. `sweep()` removes each upload with no write for a
 * time, so an upload that a client left does not keep its parts. A host starts the sweep from a loop of its service.
 */

import { wallClock, type WallClock } from "@mark1russell7/algebra/clock";
import { BackupError, DEFAULT_CHUNK_BYTES, putChunks, type BlobStore, type StoredBytes } from "@mark1russell7/backup";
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
import {
  DOC_PREFIX,
  docRef,
  fileRef,
  jsonBytes,
  lockOf,
  OWNED_FORMAT,
  parseJson,
  PROOF_MARK,
  PROVED_PREFIX,
  readStoredBytes,
  storedBytesOf,
  storedDocumentOf,
  storedMediaOf,
  writeStoredBytes,
  type StoredDocument,
} from "./records.js";
import { errorTypeOf, MEDIA_ATTRIBUTES, observedMediaCall } from "./telemetry.js";
import { isStored, mediaIds, withReceived } from "./transfer.js";

/** The options of `mediaStore()`. */
export interface MediaStoreOptions {
  /** The size of the chunks of a complete file in the blob store. The default is `DEFAULT_CHUNK_BYTES` of backup, 8 MiB. */
  readonly chunkBytes?: number | undefined;
  /**
   * The proof that a new owner of a stored file gives. With `"id"`, the id of the file is enough: a new document gets the
   * file, and its owner sends no byte. With `"bytes"`, each new owner sends all the bytes one time. Until then, the file is
   * not complete for that owner. The default is `"id"`.
   */
  readonly proof?: "id" | "bytes" | undefined;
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
}

/** The format of the JSON of an upload record. */
const UPLOAD_FORMAT = "media-upload/1";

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

/** The ref of the proof that an owner sent all the bytes of a file. */
const provedRef = (id: string, owner: string): string => `${PROVED_PREFIX}${id}/${owner}`;

/** The id of the file of 0 bytes. */
const EMPTY_ID = sha256Hex(new Uint8Array(0));

function byStart(a: ByteRange, b: ByteRange): number {
  return a.start - b.start;
}

/**
 * This function makes the media store over a blob store. A test gives a blob store over a temporary folder
 * (`blobStore(folderBytes(folder))`) or over the memory (`blobStore(memoryBytes())`).
 */
export function mediaStore(blobs: BlobStore, options: MediaStoreOptions = {}): CheckedMediaStore {
  const chunkBytes = options.chunkBytes ?? DEFAULT_CHUNK_BYTES;
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1) throw new RangeError(`mediaStore: chunkBytes is a safe integer of 1 or more, not ${String(chunkBytes)}`);
  const clock = options.clock ?? wallClock();
  const needsBytes = options.proof === "bytes";
  const lock = lockOf(blobs);
  const refs = blobs.refs;

  /** This function gives the error of damaged stored bytes. The message goes to a caller, so only the cause names the store. */
  const damaged = (what: string, cause: string, options?: { readonly cause: unknown }): MediaStoreError =>
    new MediaStoreError("DAMAGED", `${what} is missing or damaged in the store`, { cause: new Error(`${cause} on ${blobs.label}`, options) });

  /** This function runs a read of the store. A wrong hash and a wrong seal give `DAMAGED`. Each other error stays as it is. */
  const undamaged = async <T>(what: string, name: string, run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      if (error instanceof BackupError && (error.code === "bad-hash" || error.code === "bad-seal")) throw damaged(what, `The bytes of ${name} are not correct`, { cause: error });
      throw error;
    }
  };

  const readJson = async (name: string, what: string): Promise<unknown> => {
    const bytes = await undamaged(what, name, () => refs.get(name));
    if (bytes === undefined) return undefined;
    try {
      return parseJson(bytes);
    } catch (error) {
      throw damaged(what, `The record ${name} is not JSON`, { cause: error });
    }
  };

  const fileRecord = (id: string): string => `The record of the file ${id}`;

  const readFile = async (id: string): Promise<StoredBytes | undefined> => {
    const value = await readJson(fileRef(id), fileRecord(id));
    if (value === undefined) return undefined;
    const record = storedBytesOf(value, id);
    if (record === undefined) throw damaged(fileRecord(id), `The record ${fileRef(id)} is not a record of stored bytes`);
    return record;
  };

  const readUpload = async (pool: Pool): Promise<UploadRecord | undefined> => {
    const what = "The record of an open upload";
    const value = await readJson(pool.upload, what);
    if (value === undefined) return undefined;
    if (!isRecord(value) || value["format"] !== UPLOAD_FORMAT || !Number.isSafeInteger(value["size"]) || !Array.isArray(value["parts"]) || !value["parts"].every(isByteRange)) {
      throw damaged(what, `The record ${pool.upload} is not a record of an upload`);
    }
    const at = value["at"];
    return { size: value["size"] as number, parts: value["parts"] as ByteRange[], at: Number.isSafeInteger(at) ? (at as number) : undefined };
  };

  const writeUpload = (pool: Pool, upload: UploadRecord): Promise<void> =>
    refs.put(pool.upload, jsonBytes({ format: UPLOAD_FORMAT, size: upload.size, parts: [...upload.parts].sort(byStart), at: clock.now() }));

  /** This function reads a document and its owner. A plain document is from an earlier version: it has no owner. */
  const readDocument = async (name: string): Promise<StoredDocument | undefined> => {
    const what = `The record of the document ${name}`;
    const value = await readJson(docRef(name), what);
    if (value === undefined) return undefined;
    const stored = storedDocumentOf(value);
    if (stored === undefined) throw damaged(what, `The record ${docRef(name)} is not a record of a document with an owner`);
    return stored;
  };

  /** This function tells if the store has a ref, also a ref with damaged bytes. */
  const isThere = async (ref: string): Promise<boolean> => {
    try {
      return (await undamaged("The record", ref, () => refs.get(ref))) !== undefined;
    } catch (error) {
      if (error instanceof MediaStoreError) return true;
      throw error;
    }
  };

  /** This function tells if an owner gave the proof of the bytes of a file. The file of 0 bytes needs no proof. */
  const isProved = async (id: string, owner: string): Promise<boolean> => id === EMPTY_ID || isThere(provedRef(id, owner));

  /** This function tells if the document still waits for the bytes of its own owner. Another owner can have the file complete. */
  const owesBytes = async (id: string, stored: StoredDocument): Promise<boolean> =>
    needsBytes && stored.owner !== undefined && stored.owes?.includes(id) !== false && !(await isProved(id, stored.owner));

  /** This function writes a document and its owner in one record, so a crash leaves the old record or the new record. */
  const writeDocument = (name: string, owner: string, owes: readonly string[], document: unknown): Promise<void> =>
    refs.put(docRef(name), jsonBytes({ format: OWNED_FORMAT, owner, ...(needsBytes ? { owes } : {}), document }));

  /** This function gives the names of all documents. */
  const documentNames = async (): Promise<readonly string[]> => {
    const names: string[] = [];
    for await (const ref of refs.names(DOC_PREFIX)) names.push(ref.slice(DOC_PREFIX.length));
    return names;
  };

  const checkedDocument = (value: unknown): MediaDocument => {
    const checked = checkMediaDocument(value);
    if (checked.tag === "err") {
      const cause = new MediaDocumentError(checked.error);
      throw new MediaStoreError("BAD_DOCUMENT", cause.message, { cause });
    }
    return checked.value;
  };

  /** This function gives the media document of a record. A document that is not correct gives `BAD_DOCUMENT`. */
  const mediaOf = ({ value }: StoredDocument): MediaDocument => storedMediaOf(value) ?? checkedDocument(value);

  /**
   * This function writes the field `owes` in each document from before the option: the files that the store still waits
   * for. It does this one time. An error of one document does not stop the others: that document stays as it is, so its
   * owner sends the bytes. The function gives the first such error.
   */
  const recordDebts = async (): Promise<{ readonly error?: unknown }> => {
    if (await isThere(PROOF_MARK)) return {};
    const errors: unknown[] = [];
    for (const name of await documentNames()) {
      const run = lock.run(`doc/${name}`, async () => {
        const stored = await readDocument(name);
        if (stored?.owner === undefined || stored.owes !== undefined) return;
        const document = mediaOf(stored);
        const owes: string[] = [];
        for (const id of mediaIds(document)) {
          if (!isStored(document.$media[id]!) || id === EMPTY_ID) continue;
          if ((await isThere(ownedPool(id, stored.owner).upload)) || !(await isThere(fileRef(id)))) owes.push(id);
          // The right is of the owner, so each later document of that owner has it too
          else await refs.put(provedRef(id, stored.owner), new Uint8Array(0));
        }
        await writeDocument(name, stored.owner, owes, stored.value);
      });
      await run.catch((error: unknown) => errors.push(error));
    }
    await refs.put(PROOF_MARK, new Uint8Array(0));
    return errors.length === 0 ? {} : { error: errors[0] };
  };

  /** This function gives a span to a step over all documents. The error of one document is a failure of the span, and the store goes on. */
  const observedProof = (method: string, run: () => Promise<{ readonly error?: unknown }>): Promise<unknown> =>
    observedMediaCall(method, {}, run, ({ error }) => (error === undefined ? { outcome: "ok" } : { outcome: "error", errorType: errorTypeOf(error) }));

  let prepared: Promise<void> | undefined;
  /** This function makes the records correct for the option `proof` of this store, one time. After an error, the next call tries again. */
  const prepare = (): Promise<void> => {
    const step = async (): Promise<void> => {
      if (!needsBytes) return void (await refs.delete(PROOF_MARK));
      await observedProof("media.proof", recordDebts);
    };
    prepared ??= step().catch((error: unknown) => {
      prepared = undefined;
      throw error;
    });
    return prepared;
  };
  /** Only a store with the option reads the field `owes`, so only its calls wait for the step. A put waits in each store. */
  const prepareProof = async (): Promise<void> => {
    if (needsBytes) await prepare();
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
  const finish = async (id: string, pool: Pool, upload: UploadRecord, owner: string | undefined): Promise<MediaChunkResult> => {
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
      const kept = { size: upload.size, parts: parts.filter((part) => !lost.includes(part)) };
      await writeUpload(pool, kept);
      return partial(id, kept);
    }
    const reject = async (): Promise<never> => {
      await dropParts(pool);
      await writeUpload(pool, { size: upload.size, parts: [] });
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
    if (needsBytes) {
      // The other owners keep their uploads: each one sends the bytes
      if ((await readFile(id)) === undefined) {
        const stored = await putChunks(blobs, source(), chunkBytes);
        if (stored.id !== id || stored.size !== upload.size) return reject();
        await writeFile(stored);
      }
      // A document from an earlier version has no owner, so it needs no proof
      if (owner !== undefined) await refs.put(provedRef(id, owner), new Uint8Array(0));
      await dropParts(pool);
      await refs.delete(pool.upload);
      return complete(id, upload.size);
    }
    const stored = await putChunks(blobs, source(), chunkBytes);
    // A part that changed between the two reads gives a different hash: the blobs stay, and no record names them.
    if (stored.id !== id || stored.size !== upload.size) return reject();
    await writeFile(stored);
    await dropUploads(id);
    return complete(id, upload.size);
  };

  /**
   * This function gives the ids of the files whose bytes the store checks: the files of the store and the embedded files.
   * A linked file is not one of them, because no person showed its bytes.
   */
  const shownIds = (document: MediaDocument): readonly string[] => mediaIds(document).filter((id) => document.$media[id]!.state !== "linked");
  /** This function gives the same ids for a record. A document that is not correct has none. */
  const shownIdsOf = ({ value }: StoredDocument): readonly string[] => {
    const document = storedMediaOf(value);
    return document === undefined ? [] : shownIds(document);
  };

  /**
   * This function removes each proof of an owner that has no document with the file. It reads the documents only when
   * there is a proof. A document that gives an error can have any file, so no proof goes then. The next sweep tries again.
   * The function gives that error.
   */
  const dropProofs = async (): Promise<{ readonly error?: unknown }> => {
    const unused = new Set<string>();
    for await (const ref of refs.names(PROVED_PREFIX)) unused.add(ref);
    if (unused.size === 0) return {};
    for (const name of await documentNames()) {
      try {
        const stored = await readDocument(name);
        if (stored?.owner !== undefined) for (const id of shownIds(mediaOf(stored))) unused.delete(provedRef(id, stored.owner));
      } catch (error) {
        return { error };
      }
    }
    for (const ref of unused) await refs.delete(ref);
    return {};
  };

  const requireName = (name: string): void => {
    if (!isMediaName(name)) throw new RangeError(`The name ${JSON.stringify(name)} is not a name of a document: 1 to 200 characters of A-Z a-z 0-9 . _ + -`);
  };

  /** This function gives a document with the state of each file in the store. The caller did the check of the access. */
  const statusOf = async (name: string, stored: StoredDocument): Promise<MediaStatusResult> => {
    let document = mediaOf(stored);
    const files: MediaFileStatus[] = [];
    const missing: string[] = [];
    for (const id of mediaIds(document)) {
      const entry: MediaEntry = document.$media[id]!;
      let ranges: ByteRange[] = [];
      if (isStored(entry)) {
        const file = (await owesBytes(id, stored)) ? undefined : await readFile(id);
        if (file !== undefined) {
          ranges = file.size === 0 ? [] : [{ start: 0, end: file.size }];
          // A record of the file makes it complete, also with 0 bytes: withReceived gives pending for a count of 0.
          const { path, type, size, sha256 } = entry;
          document = { $media: { ...document.$media, [id]: { path, type, size, sha256, state: "complete" } }, $data: document.$data };
        } else {
          const upload = await readUpload(poolOf(id, stored.owner));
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
    return { name, document, files, missing };
  };

  return {
    async putDocument(name, value, token) {
      requireName(name);
      if (token !== undefined && !isOwnerToken(token)) throw new RangeError("An owner token has 22 to 128 characters of A-Z a-z 0-9 _ -");
      const document = checkedDocument(value);
      const ids = mediaIds(document);
      await prepare();
      // The lock of the name keeps the owner of a new document: two puts of one name in one process go in turn.
      return lock.run(`doc/${name}`, async () => {
        const before = await readDocument(name);
        if (before?.owner !== undefined && !ownedBy(before, token)) throw notOwner(name);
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
            const upload = await readUpload(ownedPool(id, owner));
            if (upload !== undefined && upload.size !== entry.size) {
              throw new MediaStoreError("SIZE_CONFLICT", `The store waits for ${upload.size} bytes of the file ${id}, not ${entry.size}`);
            }
          }
        }
        // The owner of the last put of this name keeps its rights, so a new put of it asks for no byte again.
        const hadBefore = new Set(before?.owner === owner && needsBytes ? shownIdsOf(before) : []);
        const owes: string[] = [];
        const missing: string[] = [];
        let stored = document;
        for (const id of ids) {
          const entry = document.$media[id]!;
          if (!isStored(entry)) continue;
          stored = withReceived(stored, id, 0);
          const pool = ownedPool(id, owner);
          const has = await lock.run(id, async () => {
            const file = await readFile(id);
            const hasRight = async () => (hadBefore.has(id) ? !(await owesBytes(id, before!)) : isProved(id, owner));
            // With no file, nobody sent the bytes. The record says so, because another owner can send them later.
            const owing = needsBytes && id !== EMPTY_ID && (file === undefined || !(await hasRight()));
            if (owing) owes.push(id);
            if (file !== undefined && !owing) return true;
            if (entry.size === 0) {
              await writeFile(await putChunks(blobs, [], chunkBytes));
              return true;
            }
            const upload = await readUpload(pool);
            if (upload !== undefined && upload.size !== entry.size) throw new MediaStoreError("SIZE_CONFLICT", `The store waits for ${upload.size} bytes of the file ${id}, not ${entry.size}`);
            // The write gives an open upload the time of now, so a sweep does not drop an upload that starts again.
            await writeUpload(pool, upload ?? { size: entry.size, parts: [] });
            return false;
          });
          if (!has) missing.push(id);
        }
        await writeDocument(name, owner, owes, stored);
        return { name, missing, token: kept } satisfies MediaPutResult;
      });
    },

    async dropDocument(name, token) {
      requireName(name);
      await prepareProof();
      return lock.run(`doc/${name}`, async () => {
        const stored = await readDocument(name);
        if (!ownedBy(stored, token)) throw notOwner(name);
        const dropped: string[] = [];
        // A document with no owner shares its uploads with each other document with no owner: they stay for the sweep.
        const owner = stored.owner;
        const document = storedMediaOf(stored.value);
        if (owner !== undefined && document !== undefined) {
          for (const id of mediaIds(document)) {
            if (!isStored(document.$media[id]!)) continue;
            const pool = ownedPool(id, owner);
            await lock.run(id, async () => {
              if ((await readUpload(pool)) === undefined) return;
              await dropParts(pool);
              await refs.delete(pool.upload);
              dropped.push(id);
            });
          }
        }
        // The uploads go first. Thus after a crash the document stays, and a second drop ends the work.
        await refs.delete(docRef(name));
        return { name, dropped } satisfies MediaDropResult;
      });
    },

    async sweep(olderThanMs) {
      if (!Number.isSafeInteger(olderThanMs) || olderThanMs < 0) throw new RangeError(`sweep: olderThanMs is a safe integer of 0 or more, not ${String(olderThanMs)}`);
      await prepareProof();
      const cutoff = clock.now() - olderThanMs;
      let uploads = 0;
      let parts = 0;
      let stamped = 0;
      for (const { id, pool } of (await allPools()).values()) {
        // The lock of the id keeps a chunk and a put of the file out during the drop.
        await lock.run(id, async () => {
          const upload = await readUpload(pool);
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
      if (needsBytes) await observedProof("media.proof.sweep", dropProofs);
      return { uploads, parts, stamped } satisfies MediaSweepResult;
    },

    async putChunk(id, offset, bytes, token) {
      if (!isMediaId(id)) throw new RangeError(`The id ${JSON.stringify(id)} is not a SHA-256 in 64 lowercase hex characters`);
      await prepareProof();
      return lock.run(id, async () => {
        const owner = token === undefined ? undefined : ownerOf(token);
        const file = needsBytes && (owner === undefined || !(await isProved(id, owner))) ? undefined : await readFile(id);
        if (file !== undefined) return complete(id, file.size);
        // The token selects the upload of its owner. A call with no token goes to the upload of a document with no owner.
        const pool = poolOf(id, owner);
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
          next = { size: upload.size, parts: [...upload.parts, range] };
          await writeUpload(pool, next);
        }
        return rangeBytes(next.parts) === next.size ? finish(id, pool, next, owner) : partial(id, next);
      });
    },

    async status(name, token) {
      requireName(name);
      await prepareProof();
      const stored = await readDocument(name);
      // A missing document and a wrong token give the same error, so the answer does not tell if the name exists.
      if (!ownedBy(stored, token)) throw notOwner(name);
      return statusOf(name, stored);
    },

    async open(name) {
      requireName(name);
      await prepareProof();
      const stored = await readDocument(name);
      return stored === undefined ? undefined : statusOf(name, stored);
    },

    async has(id) {
      if (!isMediaId(id)) throw new RangeError(`The id ${JSON.stringify(id)} is not a SHA-256 in 64 lowercase hex characters`);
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
      if (!isMediaId(id)) throw new RangeError(`The id ${JSON.stringify(id)} is not a SHA-256 in 64 lowercase hex characters`);
      const file = await readFile(id);
      if (file === undefined) {
        if ((await readUpload(legacyPool(id))) !== undefined || (await hasOwnedUpload(id))) throw new MediaStoreError("NOT_COMPLETE", `The store waits for bytes of the file ${id}, so a read of it is not possible yet`);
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
        const what = `A chunk of the file ${id}`;
        const blob = await undamaged(what, `the chunk ${chunk.id}`, () => blobs.get(chunk.id));
        if (blob === undefined || blob.length !== chunk.size) throw damaged(what, `The chunk ${chunk.id} is not complete`);
        const from = Math.max(offset, start);
        const to = Math.min(end, at);
        bytes.set(blob.subarray(from - start, to - start), from - offset);
      }
      return { id, size: file.size, offset, bytes } satisfies MediaReadResult;
    },
  };
}
