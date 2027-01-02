/**
 * The equality of two stored values, for the decisions of the sync.
 */

const isPlain = (value: object): boolean => {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/** True when two lists of pairs have the same length and the same pairs at each index. */
const samePairs = (a: ReadonlyArray<readonly unknown[]>, b: ReadonlyArray<readonly unknown[]>): boolean =>
  a.length === b.length && a.every((pair, index) => pair.every((part, at) => sameValue(part, b[index]![at])));

/** The bytes of a buffer or of a view of a buffer. */
const bytesOf = (value: ArrayBuffer | ArrayBufferView): Uint8Array =>
  value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);

/**
 * This function tells if two values of a structured clone are equal by their content.
 *
 * - The order of the keys of an object does not count. A key with the value undefined counts as no key.
 * - `NaN` is equal to `NaN`, and `0` is equal to `-0`.
 * - The order of a `Map` and of a `Set` counts, because a clone keeps it.
 * - Two objects of another kind, for example two blobs, are equal only when they are the same object.
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b || (a !== a && b !== b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, index) => sameValue(item, b[index]));
  if (Array.isArray(b)) return false;
  if (a instanceof Date) return b instanceof Date && sameValue(a.getTime(), b.getTime());
  if (a instanceof RegExp) return b instanceof RegExp && String(a) === String(b);
  if (a instanceof Map) return b instanceof Map && samePairs([...a], [...b]);
  if (a instanceof Set) return b instanceof Set && samePairs([...a].map((item) => [item]), [...b].map((item) => [item]));
  if (a instanceof ArrayBuffer || ArrayBuffer.isView(a)) {
    if (!(b instanceof ArrayBuffer || ArrayBuffer.isView(b)) || a.constructor !== b.constructor) return false;
    const [left, right] = [bytesOf(a), bytesOf(b)];
    return left.length === right.length && left.every((byte, index) => byte === right[index]);
  }
  if (!isPlain(a) || !isPlain(b)) return false;
  const [left, right] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => sameValue(left[key], right[key]));
}

/**
 * This function tells if two values have the same JSON. The order of the keys does not count, because a server can
 * store an object with its keys in another order. Two values without JSON, for example with a BigInt, are compared by
 * their content.
 */
export function sameJson(a: unknown, b: unknown): boolean {
  let left: string | undefined;
  let right: string | undefined;
  try {
    left = JSON.stringify(a);
    right = JSON.stringify(b);
  } catch {
    return sameValue(a, b);
  }
  if (left === right) return true;
  // The texts of two values that differ only in the order of their keys have the same length
  if (left === undefined || right === undefined || left.length !== right.length) return false;
  return sameValue(JSON.parse(left), JSON.parse(right));
}
