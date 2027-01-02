/** The reads of a file in parts, and the read of a file of a document in each of its states. */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { expect, it } from "vitest";
import { bytesOf, codeOf, documentWith } from "../test/fixtures/media.js";
import { readAllMedia, readMediaFile } from "./media-bytes.js";
import { MAX_READ_BYTES } from "./media-store.js";
import { mediaStore } from "./store.js";
import { embedMedia, linkMedia } from "./transfer.js";

const [STORED, EMBEDDED, LINKED] = [bytesOf(100, 1), bytesOf(50, 2), bytesOf(30, 3)];
const [stored, embedded, linked] = [sha256Hex(STORED), sha256Hex(EMBEDDED), sha256Hex(LINKED)];

async function setup() {
  const store = mediaStore(blobStore(memoryBytes()));
  const document = linkMedia(embedMedia(documentWith(STORED, EMBEDDED, LINKED), new Map([[embedded, EMBEDDED]])), linked, "https://example.com/a");
  const { token } = await store.putDocument("shelf", document);
  await store.putChunk(stored, 0, STORED, token);
  return { store, document };
}

it("reads a stored file and an embedded file in the same way", async () => {
  const { store, document } = await setup();
  for (const [id, bytes] of [[stored, STORED], [embedded, EMBEDDED]] as const) {
    expect(await readMediaFile(store, document, id)).toEqual({ id, size: bytes.length, offset: 0, bytes });
    expect(await readMediaFile(store, document, id, 10, 5)).toEqual({ id, size: bytes.length, offset: 10, bytes: bytes.slice(10, 15) });
    expect(await readMediaFile(store, document, id, 20)).toEqual({ id, size: bytes.length, offset: 20, bytes: bytes.slice(20) });
    expect(await readMediaFile(store, document, id, 0, 0)).toMatchObject({ size: bytes.length, bytes: new Uint8Array() });
    for (const [offset, length] of [[-1, 1], [0, bytes.length + 1], [bytes.length + 1, undefined], [0.5, 1], [0, -1]] as const) {
      expect([offset, length, await codeOf(readMediaFile(store, document, id, offset, length))]).toEqual([offset, length, "BAD_RANGE"]);
    }
  }
});

it("refuses a file that is not in the document, a linked file and a base64 text that is not canonical", async () => {
  const { store, document } = await setup();
  const other = bytesOf(10, 4);
  const { token } = await store.putDocument("other", documentWith(other));
  await store.putChunk(sha256Hex(other), 0, other, token);
  // The store has the bytes, but this document does not name the file.
  expect(await codeOf(readMediaFile(store, document, sha256Hex(other)))).toBe("NO_FILE");
  expect(await codeOf(readMediaFile(store, document, linked))).toBe("NO_FILE");
  const wrong = { ...document, $media: { ...document.$media, [embedded]: { ...document.$media[embedded]!, state: "embedded" as const, base64: "A" } } };
  expect(await codeOf(readMediaFile(store, wrong, embedded))).toBe("BAD_DOCUMENT");
});

it("gives all bytes in parts of at most 4 MiB, and stops at a store that gives no byte", async () => {
  const size = 2 * MAX_READ_BYTES + 3;
  const read = async (id: string, offset = 0) => ({ id, size, offset, bytes: new Uint8Array(Math.min(size - offset, MAX_READ_BYTES)) });
  const parts: number[] = [];
  for await (const part of readAllMedia({ read }, stored)) parts.push(part.length);
  expect(parts).toEqual([MAX_READ_BYTES, MAX_READ_BYTES, 3]);
  const silent = { read: async (id: string, offset = 0) => ({ id, size, offset, bytes: new Uint8Array() }) };
  await expect(readAllMedia(silent, stored).next()).rejects.toThrow(/gave no byte at 0/);
});
