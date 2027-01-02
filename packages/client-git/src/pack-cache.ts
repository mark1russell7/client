/**
 * The reads of the pack files of one repository, in blocks that stay in memory for a short time. A walk of the history reads many
 * small parts that are near each other. Without the blocks, each part opens its file again.
 */

/** The bytes of one block. */
const BLOCK = 64 * 1024;

/** The most blocks in memory: 16 MB. The oldest use goes first. */
const BLOCKS_MAX = 256;

/** The function that reads a part of a file, or gives `null`. */
export type ReadAt = (path: string, position: number, length: number) => Uint8Array | null;

/** This function puts a value at the end of a map with a limit, and removes the oldest value over the limit. */
export function keepLast<T>(map: Map<string, T>, key: string, value: T, most: number): void {
  map.delete(key);
  map.set(key, value);
  if (map.size <= most) return;
  const [oldest] = map.keys();
  if (oldest !== undefined) map.delete(oldest);
}

/** This function gives a reader with the same answers as `readAt`, which reads whole blocks. The files must not change: a pack has its content in its name. */
export function blockReader(readAt: ReadAt): ReadAt {
  const blocks = new Map<string, Uint8Array>();
  const block = (path: string, index: number): Uint8Array | null => {
    const key = `${index}:${path}`;
    const bytes = blocks.get(key) ?? readAt(path, index * BLOCK, BLOCK);
    if (bytes !== null) keepLast(blocks, key, bytes, BLOCKS_MAX);
    return bytes;
  };
  return (path, position, length) => {
    if (position < 0) return null;
    if (length > BLOCK) return readAt(path, position, length);
    const first = Math.floor(position / BLOCK);
    const last = Math.floor((position + length - 1) / BLOCK);
    const from = position - first * BLOCK;
    const head = block(path, first);
    if (head === null || first >= last || head.length < BLOCK) return head?.subarray(from, from + length) ?? null;
    const tail = block(path, last);
    return tail === null ? null : Buffer.concat([head.subarray(from), tail.subarray(0, from + length - BLOCK)]);
  };
}
