/** The copy of a value of JSON data, with the copy function of the host. */

/** This function gives a deep copy of a value. Each browser and Node.js have the function, and the types of this package name no host. */
export const copyOf = <T>(value: T): T => (globalThis as unknown as { structuredClone<V>(value: V): V }).structuredClone(value);
