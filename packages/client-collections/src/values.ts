import { isRecord } from "@mark1russell7/optional/read";

/** True for an instance of a class, for example a `Date` or a `Map`. */
function isInstance(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype !== Object.prototype && prototype !== null;
}

/** True when an object has an own key with a value. An inherited member, for example `toString`, is no value of the object. */
function hasValue(value: Readonly<Record<string, unknown>>, key: string): boolean {
  return Object.hasOwn(value, key) && value[key] !== undefined;
}

/**
 * True when two JSON values are equal. The order of the two inputs does not count.
 *
 * - The order of the keys of an object does not count, and a key with the value `undefined` is a missing key.
 * - Two `Date` objects are equal when they have the same time. Each other instance of a class is equal only to itself.
 * - Two arrays are equal when they have the same length and equal items. A hole is equal to `undefined`.
 *
 * It differs from `deepEq` of `@mark1russell7/collections` in the second half of the first rule and in the second rule.
 * For `deepEq`, a key with the value `undefined` is a key, and two `Map` objects with the same entries are equal.
 */
export function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b) || a === b) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    // A loop over the indices: `every` does not visit a hole
    for (let i = 0; i < a.length; i++) if (!valuesEqual(a[i], b[i])) return false;
    return true;
  }
  if (!isRecord(a) || !isRecord(b)) return false;
  if (isInstance(a) || isInstance(b)) return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime());
  const keys = Object.keys(a).filter((key) => hasValue(a, key));
  return keys.length === Object.keys(b).filter((key) => hasValue(b, key)).length && keys.every((key) => hasValue(b, key) && valuesEqual(a[key], b[key]));
}
