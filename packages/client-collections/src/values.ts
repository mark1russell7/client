/** True for an object that is not an array and not null. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True for an instance of a class, for example a `Date` or a `Map`. */
function isInstance(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype !== Object.prototype && prototype !== null;
}

/**
 * True when two JSON values are equal.
 *
 * - The order of the keys of an object does not count, and a key with the value `undefined` is a missing key.
 * - Two `Date` objects are equal when they have the same time. Each other instance of a class is equal only to itself.
 */
export function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b) || a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => valuesEqual(item, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  if (isInstance(a) || isInstance(b)) return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime());
  const keys = Object.keys(a).filter((key) => a[key] !== undefined);
  return keys.length === Object.keys(b).filter((key) => b[key] !== undefined).length && keys.every((key) => b[key] !== undefined && valuesEqual(a[key], b[key]));
}
