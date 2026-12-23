/**
 * The entry `@procedures/datastore/blob`: the bytes of files over a byte store of `@mark1russell7/backup`, and the bridge
 * from an upload to a file. It operates in Node.js only.
 *
 * The adapters of a folder and of a store with the S3 interface use `blobFileBytes`. A byte store of a different product
 * makes one more adapter: `bucketFamily` joins the bytes with the records of a key store.
 */

import { blobStore, DEFAULT_CHUNK_BYTES, putChunks, type ByteStore } from "@mark1russell7/backup";
import type { ReadableMediaStore } from "@procedures/media";
import type { FileBytes } from "./family.js";

export { bucketFamily, checkedNames, type FileBytes } from "./family.js";

/** The options of `blobFileBytes`. */
export interface BlobFileBytesOptions {
  /** The most bytes of one chunk of the store. The default is 8 MiB, the default of backup. A part of a file reads full chunks. */
  readonly chunkBytes?: number | undefined;
}

/** The chunks of a file in its record: the size of each chunk but the last one, and the ids. */
interface ChunkList {
  readonly chunkBytes: number;
  readonly ids: readonly string[];
}

/** This function gives the part of a byte store under a folder. */
function under(bytes: ByteStore, folder: string): ByteStore {
  return {
    label: bytes.label,
    get: (key) => bytes.get(folder + key),
    put: (key, own) => bytes.put(folder + key, own),
    has: (key) => bytes.has(folder + key),
    delete: (key) => bytes.delete(folder + key),
    keys: async function* (prefix) {
      for await (const key of bytes.keys(folder + prefix)) yield key.slice(folder.length);
    },
  };
}

/**
 * This function keeps the bytes of files in a byte store. Each version of a file has its own folder of blobs, so a drop of
 * one version removes no byte of a different one. The blob store compares the hash of each chunk at each read.
 *
 * @param folder the folder of the container in the byte store. Two containers with one folder lose their files in a sweep.
 */
export function blobFileBytes(bytes: ByteStore, folder: string, { chunkBytes = DEFAULT_CHUNK_BYTES }: BlobFileBytesOptions = {}): FileBytes {
  const all = under(bytes, `${folder}/`);
  const blobsOf = (id: string) => blobStore(under(all, `${id}/`));
  return {
    write: async (id, source) => {
      const { size, chunks } = await putChunks(blobsOf(id), source, chunkBytes);
      return { size, parts: { chunkBytes, ids: chunks.map((chunk) => chunk.id) } satisfies ChunkList };
    },
    read: async (id, parts, start, end) => {
      const { chunkBytes: size, ids } = parts as ChunkList;
      const blobs = blobsOf(id);
      const part = new Uint8Array(end - start);
      for (let n = Math.floor(start / size); n * size < end && start < end; n += 1) {
        const chunk = await blobs.get(ids[n]!);
        if (chunk === undefined) return undefined;
        const from = Math.max(start - n * size, 0);
        part.set(chunk.subarray(from, end - n * size), n * size + from - start);
      }
      return part;
    },
    drop: async (id) => {
      for await (const key of all.keys(`${id}/`)) await all.delete(key);
    },
    ids: async () => {
      const ids = new Set<string>();
      for await (const key of all.keys("")) ids.add(key.slice(0, key.indexOf("/")));
      return [...ids];
    },
  };
}

/**
 * This function gives the bytes of a complete file of a media store as chunks, for `put` of a bucket. A client sends the
 * file with `uploadMedia` of `@procedures/media/upload`, which continues after a cut. Then the host puts it in a bucket:
 *
 * ```ts
 * await bucket.put("photos/fern.jpg", fileFromMedia(media, id), { type: "image/jpeg" });
 * ```
 *
 * @throws MediaStoreError when the media store does not have all bytes of the file
 */
export async function* fileFromMedia(media: ReadableMediaStore, id: string): AsyncIterable<Uint8Array> {
  for (let at = 0, size = 1; at < size; ) {
    const part = await media.read(id, at);
    size = part.size;
    at += part.bytes.byteLength;
    yield part.bytes;
  }
}
