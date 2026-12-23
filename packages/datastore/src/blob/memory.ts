/** The bytes of files in memory. */

import type { FileBytes } from "./family.js";

/** This function gives the chunks as one array. */
export async function joined(chunks: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  for await (const chunk of chunks) parts.push(chunk.slice());
  const all = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
}

/** This function makes empty bytes in memory. */
export function memoryFileBytes(): FileBytes {
  const files = new Map<string, Uint8Array>();
  return {
    write: async (id, chunks) => {
      const all = await joined(chunks);
      files.set(id, all);
      return { size: all.byteLength };
    },
    read: async (id, _parts, start, end) => files.get(id)?.slice(start, end),
    drop: async (id) => void files.delete(id),
    ids: async () => [...files.keys()],
  };
}
