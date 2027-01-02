/** The helpers that more than one test file of this package uses. */

import type { BlobStore } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import type { Clock } from "@mark1russell7/service/clock";
import type { MediaDocument } from "../../src/document.js";
import { MediaStoreError } from "../../src/media-store.js";
import { addMedia } from "../../src/transfer.js";

/** Bytes of a seeded pattern, so each test has its own file. */
export function bytesOf(size: number, seed: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) bytes[at] = (at * 31 + seed * 17 + (at >> 7)) & 0xff;
  return bytes;
}

/** A document with each file in the list `/photos`. A test gives the files one by one or as one list. */
export function documentWith(...files: readonly (Uint8Array | readonly Uint8Array[])[]): MediaDocument {
  let document: MediaDocument = { $media: {}, $data: { photos: [] } };
  for (const bytes of files.flatMap((file) => (file instanceof Uint8Array ? [file] : file))) {
    document = addMedia(document, { path: "/photos/-", type: "image/jpeg", size: bytes.length, sha256: sha256Hex(bytes) });
  }
  return document;
}

/** This function gives the code of the store error of a promise. Another end of the promise gives a text that is no code. */
export async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof MediaStoreError ? error.code : `not a MediaStoreError: ${String(error)}`;
  }
  return "no error";
}

/** This function gives the names of the refs of a store under a prefix, in sorted order. */
export async function names(blobs: BlobStore, prefix: string): Promise<string[]> {
  const found: string[] = [];
  for await (const name of blobs.refs.names(prefix)) found.push(name);
  return found.sort();
}

/** A clock that starts each timer at once, and keeps each delay. */
export function instantClock(): Clock & { readonly delays: number[] } {
  const delays: number[] = [];
  return {
    delays,
    now: () => 0,
    after(ms, run) {
      delays.push(ms);
      void Promise.resolve().then(run);
      return () => undefined;
    },
  };
}
