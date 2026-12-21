/** The JSON form of the values of the procedures of an exports manifest. */

/**
 * The value as JSON gives it, so a call in process gives the output of a call over HTTP. An
 * absent value and an undefined item of an array become null. A property with an undefined value
 * is absent. This function copies only the arrays and objects that change.
 *
 * The values of the codecs (`./codecs.ts`) get their JSON form. A bigint becomes its decimal
 * string. A `Date` becomes its UTC text with milliseconds. A `Date` that is not valid becomes null,
 * as `JSON.stringify` makes it, so the check of the output fails. A `Map` becomes a list of
 * entries, a `Set` becomes a list of values, and a typed array becomes a list of its numbers. A
 * number that is not finite becomes the string `"Infinity"`, `"-Infinity"` or `"NaN"`.
 */
export function jsonValue(value: unknown): unknown {
  if (value === undefined) return null;
  // The codec `non-finite`: "Infinity", "-Infinity" or "NaN". JSON.stringify() gives null for each one
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value === "bigint") return String(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (value instanceof Map) return [...value].map(([key, item]) => [jsonValue(key), jsonValue(item)]);
  if (value instanceof Set) return [...value].map(jsonValue);
  if (ArrayBuffer.isView(value) && !(value instanceof DataView)) return Array.from(value as unknown as ArrayLike<unknown>, jsonValue);
  if (Array.isArray(value)) {
    let copy: unknown[] | undefined;
    for (const [index, item] of value.entries()) {
      const json = jsonValue(item);
      if (json !== item) (copy ??= [...value])[index] = json;
    }
    return copy ?? value;
  }
  if (value === null || typeof value !== "object") return value;
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) return value;
  let copy: Record<string, unknown> | undefined;
  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) {
      copy ??= { ...value };
      delete copy[key];
      continue;
    }
    const json = jsonValue(item);
    if (json !== item) (copy ??= { ...value })[key] = json;
  }
  return copy ?? value;
}
