/**
 * The interface of the store of the procedures. The procedures call it, and a host gives it to `createMediaModule()`.
 *
 * This file has no import of a platform, so the module stays a browser entry. The entry `./store` has the store over
 * the blob store of `@mark1russell7/backup`: a folder, the memory or the S3 API.
 */

import type { MediaDocument, MediaState } from "./document.js";
import type { ByteRange } from "./ranges.js";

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

/** The answer of `putDocument`. */
export interface MediaPutResult {
  readonly name: string;
  /** The ids of the files whose bytes the store does not have, in sorted order. */
  readonly missing: readonly string[];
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

/** The store of media documents and of the bytes of their files. */
export interface MediaStore {
  /**
   * This method checks and keeps a document under its name, and gives the ids of the files that the store does not
   * have. The document replaces a document with the same name.
   */
  putDocument(name: string, document: unknown): Promise<MediaPutResult>;
  /** This method keeps the bytes of one file at an offset. After the last byte, it checks the SHA-256 of the file. */
  putChunk(id: string, offset: number, bytes: Uint8Array): Promise<MediaChunkResult>;
  /** This method gives the document of the name with the state of each file in the store. */
  status(name: string): Promise<MediaStatusResult>;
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

/** The kinds of the faults of a media store. */
export type MediaStoreErrorCode =
  /** The store has no document with the name. */
  | "NO_DOCUMENT"
  /** No document of the store names the file, so the store does not know its size. */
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
