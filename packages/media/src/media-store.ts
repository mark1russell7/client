/**
 * The interface of the store of the procedures. The procedures call it, and a host gives it to `createMediaModule()`.
 *
 * This file has no import of a platform, so the module stays a browser entry. The entry `./store` has the store over
 * the blob store of `@mark1russell7/backup`: a folder, the memory or the S3 API.
 */

import type { MediaDocument, MediaState } from "./document.js";
import type { ByteRange } from "./ranges.js";
import { secureRandomBytes } from "./web.js";

const NAME = /^[A-Za-z0-9._+-]{1,200}$/;

/**
 * This function tells if a text is the name of a document in a store. A name has 1 to 200 characters of
 * `[A-Za-z0-9._+-]`, and it is not `.` or `..`. Thus a name is also one segment of a key of a byte store.
 */
export function isMediaName(text: unknown): text is string {
  return typeof text === "string" && NAME.test(text) && text !== "." && text !== "..";
}

/** The state of one file in the store, with the ranges of its bytes that the store has. */
export interface MediaFileStatus {
  /** The id of the file: the SHA-256 of its bytes. */
  readonly id: string;
  /** The JSON Pointer of the file in `$data`. */
  readonly path: string;
  readonly type: string;
  readonly size: number;
  /** The state from the store, not from the client. */
  readonly state: MediaState;
  /** The number of bytes that the store has. An embedded or a linked file has 0. */
  readonly received: number;
  /** The ranges of the bytes that the store has, in their normal form. A client sends only the other bytes. */
  readonly ranges: readonly ByteRange[];
}

/** The options of `putDocument`. */
export interface MediaPutOptions {
  /** True keeps the document that the store has under the name. The default is false: the new document replaces it. */
  readonly keep?: boolean | undefined;
}

/** The answer of `putDocument`. */
export interface MediaPutResult {
  readonly name: string;
  /** The ids of the files whose bytes the store does not have, in sorted order. */
  readonly missing: readonly string[];
  /**
   * The owner token of the document. The calls that change or show the document need it. A store without owners
   * gives no token.
   */
  readonly token?: string | undefined;
}

/** The answer of `putChunk`. */
export interface MediaChunkResult {
  readonly id: string;
  readonly size: number;
  /** `partial` while bytes are missing, `complete` after the check of the SHA-256. */
  readonly state: "partial" | "complete";
  /** The number of bytes that the store has. */
  readonly received: number;
  /** The ranges of the bytes that the store has. */
  readonly ranges: readonly ByteRange[];
}

/** The answer of `status`: the document with the state of each file from the store. */
export interface MediaStatusResult {
  readonly name: string;
  readonly document: MediaDocument;
  /** Each file of the document, in the sorted order of the ids. */
  readonly files: readonly MediaFileStatus[];
  /** The ids of the files whose bytes the store does not have, in sorted order. */
  readonly missing: readonly string[];
}

/** The most bytes of one read: 4 MiB, the same limit as the bytes of one chunk. */
export const MAX_READ_BYTES: number = 4 * 1024 * 1024;

/** The answer of `read`: a range of the bytes of a complete file. */
export interface MediaReadResult {
  readonly id: string;
  /** The number of bytes of all the file. */
  readonly size: number;
  /** The position of the first byte of `bytes` in the file. */
  readonly offset: number;
  readonly bytes: Uint8Array;
}

const TOKEN = /^[A-Za-z0-9_-]{22,128}$/;

/**
 * This function tells if a text has the form of an owner token: 22 to 128 characters of `[A-Za-z0-9_-]`. The form has
 * room for 128 random bits. The function does not examine the source of the token: `createOwnerToken()` makes a good one.
 */
export function isOwnerToken(text: unknown): text is string {
  return typeof text === "string" && TOKEN.test(text);
}

/**
 * This function makes a new owner token: 32 bytes of the random source of the platform, in 64 hex characters. It
 * operates in a browser and in Node.js. A client that resumes an upload in a new process makes the token first, and
 * keeps it.
 */
export function createOwnerToken(): string {
  let text = "";
  for (const byte of secureRandomBytes(32)) text += byte.toString(16).padStart(2, "0");
  return text;
}

/**
 * The store of media documents and of the bytes of their files.
 *
 * The owner token binds each upload to its owner. The store keeps only the SHA-256 of a token. A document that a put
 * gave to an owner needs the same token for each change and each status. A wrong or missing token gives `NOT_OWNER`,
 * also for a name that the store does not have.
 */
export interface MediaStore {
  /**
   * This method checks and keeps a document under its name. It gives the ids of the files that the store does not
   * have, and the owner token. The document replaces a document with the same name. A document with an owner needs
   * its token. For a name with no owner, the store takes the token of the caller or makes a new token. With `keep`, a
   * document that the store has under the name stays, and the store waits for its files again.
   */
  putDocument(name: string, document: unknown, token?: string, options?: MediaPutOptions): Promise<MediaPutResult>;
  /**
   * This method keeps the bytes of one file at an offset. After the last byte, it checks the SHA-256 of the file. The
   * token is the owner token of a document that waits for the file. The store has no limit for the bytes of a chunk: the
   * limit of 4 MiB is a rule of the procedure `media.chunk`.
   */
  putChunk(id: string, offset: number, bytes: Uint8Array, token?: string): Promise<MediaChunkResult>;
  /** This method gives the document of the name with the state of each file in the store. A document with an owner needs its token. */
  status(name: string, token?: string): Promise<MediaStatusResult>;
  /**
   * This method gives the bytes of a complete file from `offset` (default 0). Without `length`, it gives the bytes to
   * the end, at most `MAX_READ_BYTES`. A range past the end of the file is refused. A store without it has no
   * procedure `media.read`.
   */
  read?(id: string, offset?: number, length?: number): Promise<MediaReadResult>;
}

/** A media store with the method `read`. The store of the entry `./store` is one. */
export interface ReadableMediaStore extends MediaStore {
  read(id: string, offset?: number, length?: number): Promise<MediaReadResult>;
}

/** The result of `dropDocument()`. */
export interface MediaDropResult {
  readonly name: string;
  /** The ids of the files whose upload of the owner the store dropped: the files that the document waited for. */
  readonly dropped: readonly string[];
}

/** The result of `sweep()`. */
export interface MediaSweepResult {
  /** The count of the uploads that the store dropped. */
  readonly uploads: number;
  /** The count of the parts of files that the store dropped, also the parts that a crash left with no upload. */
  readonly parts: number;
  /** The count of the uploads with no time, from an earlier version of the store. The sweep gave each one the current time. */
  readonly stamped: number;
  /** The count of the upload records that the store could not read. The sweep removed them with their parts. Absent for 0. */
  readonly damaged?: number | undefined;
}

/**
 * A media store that drops a document and old uploads. The store of the entry `./store` is one.
 *
 * A drop does not remove the bytes of a complete file: a file is content-addressed, so other documents can name it.
 */
export interface ManagedMediaStore extends ReadableMediaStore {
  /**
   * This method removes the document of the name, and the uploads of its owner for the files that the document waits
   * for. An upload that another document of the owner waits for stays. A document with an owner needs its token.
   */
  dropDocument(name: string, token?: string): Promise<MediaDropResult>;
  /**
   * This method removes each upload that received no write for `olderThanMs` milliseconds or more, with its parts.
   * Then the store waits for no bytes of that file. A client puts its document again to resume.
   */
  sweep(olderThanMs: number): Promise<MediaSweepResult>;
}

/**
 * A media store that gives a document to its host with no owner token. The store of the entry `./store` is one.
 *
 * A host uses `open` only after its own access check. No procedure of this package uses it.
 */
export interface HostMediaStore extends ManagedMediaStore {
  /** This method gives the answer of `status` with no owner token, or `undefined` when the store has no document of the name. */
  open(name: string): Promise<MediaStatusResult | undefined>;
}

/**
 * A media store that tells its host if it holds a file. The store of the entry `./store` is one.
 *
 * A host uses `has` only for its own checks. No procedure of this package uses it, because the answer tells a caller
 * that a file exists.
 */
export interface CheckedMediaStore extends HostMediaStore {
  /**
   * This method tells if the store has the record of the complete file and each of its chunks. It reads the record, and
   * it asks the blob store for each chunk. It reads no chunk, so a check of many large files is cheap. It does not find
   * a chunk with bad bytes: a `read` finds that. A missing or broken record gives false. The method writes nothing, so
   * it also operates over a byte store that only reads, for example a snapshot of a backup.
   */
  has(id: string): Promise<boolean>;
}

/** The kinds of the faults of a media store. */
export type MediaStoreErrorCode =
  /**
   * The token is not the owner token of the document, or of an upload of the file. The store also gives this code
   * for a name or a file that it does not have. Thus the code does not tell if a name exists.
   */
  | "NOT_OWNER"
  /**
   * The store has no document with the name. The store of the entry `./store` does not give this code: it gives
   * `NOT_OWNER`. A host with its own store can give it.
   */
  | "NO_DOCUMENT"
  /**
   * No document of the store names the file, so the store does not know its size. The store of the entry `./store`
   * does not give this code: it gives `NOT_OWNER`. A host with its own store can give it.
   */
  | "NO_UPLOAD"
  /** The value is not a media document. The `issues` of the cause tell each problem. */
  | "BAD_DOCUMENT"
  /** The bytes of a file do not have the SHA-256 of its id. The store dropped them. */
  | "BAD_HASH"
  /** A chunk is outside the file, is empty, or overlaps bytes that the store has. */
  | "BAD_CHUNK"
  /** Two documents give two sizes to the bytes of one id. */
  | "SIZE_CONFLICT"
  /** The store has no bytes of the file and does not wait for them. */
  | "NO_FILE"
  /** The store waits for bytes of the file, so a read of it is not possible yet. */
  | "NOT_COMPLETE"
  /** A range of a read is not in the file, or has more than `MAX_READ_BYTES`. */
  | "BAD_RANGE";

/** The error of a media store. It has a code, so a caller can act on the kind of the fault. */
export class MediaStoreError extends Error {
  /** The kind of the fault. */
  readonly code: MediaStoreErrorCode;
  override readonly name: string = "MediaStoreError";

  constructor(code: MediaStoreErrorCode, message: string, options?: { readonly cause?: unknown }) {
    super(message, options);
    this.code = code;
  }
}

/**
 * This function tells if an error is a `MediaStoreError`, also of a second copy of this package. A program can have two copies, and
 * `instanceof` is false for the class of the other copy. Thus the function reads the name and the code.
 */
export function isMediaStoreError(error: unknown): error is MediaStoreError {
  return error instanceof MediaStoreError || (error instanceof Error && error.name === "MediaStoreError" && typeof (error as { readonly code?: unknown }).code === "string");
}
