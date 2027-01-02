/**
 * This function sets a field as an own property of an object. An assignment with the key
 * `__proto__` changes the prototype, and a value from `JSON.parse` or a database can have that key
 * (the same rule as `applyPatch`).
 */
export function setOwnField(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}
