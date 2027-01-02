/**
 * Small functions that several modules of the package use. No entry exports them. The file imports
 * nothing, so each browser entry can load it.
 */

/** True for a whole number of 0 or more. */
export function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** A random text of 8 letters and digits. It is a name that no other writer has, and not a secret. */
export function randomText(): string {
  return Math.random().toString(36).slice(2, 10).padEnd(8, "0");
}

/**
 * This function finds the first value of `value` that JSON does not keep: a number that is not finite, a bigint, a
 * function, a symbol, an undefined element of a list, or an object that is not a plain object. It gives the place as a
 * JSON Pointer, or undefined when JSON keeps each value. An undefined field is no fault: JSON leaves it out. An object
 * that contains itself is a fault at the place of the second visit.
 */
export function notJsonAt(value: unknown): string | undefined {
  const open = new Set<object>();
  const walk = (at: unknown, path: string): string | undefined => {
    if (at === null || typeof at === "string" || typeof at === "boolean") return undefined;
    if (typeof at === "number") return Number.isFinite(at) ? undefined : path;
    if (typeof at !== "object" || open.has(at)) return path;
    const prototype: unknown = Object.getPrototypeOf(at);
    const list = Array.isArray(at);
    if (!list && prototype !== null && prototype !== Object.prototype) return path;
    open.add(at);
    for (const [key, entry] of list ? at.entries() : Object.entries(at)) {
      if (entry === undefined && !list) continue;
      const bad = walk(entry, `${path}/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`);
      if (bad !== undefined) return bad;
    }
    open.delete(at);
    return undefined;
  };
  return walk(value, "");
}
