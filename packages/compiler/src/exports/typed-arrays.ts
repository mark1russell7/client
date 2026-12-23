/**
 * The table of the typed arrays of the codec `typed-array`: the range of the items of each type.
 * The lane `compiler-rules` of `mutation.json` mutates this file on its own, so the loss of its
 * tests fails the nightly run.
 */

import type { ExportsJsonSchema } from "./types.js";

/** A typed array of numbers with the codec `typed-array`: the schema of its items, and its factory. */
export interface TypedArrayType {
  readonly items: ExportsJsonSchema;
  readonly from: (items: readonly number[]) => ArrayLike<number>;
}

const integers = (bits: number, signed: boolean): ExportsJsonSchema =>
  signed ? { type: "integer", minimum: -(2 ** (bits - 1)), maximum: 2 ** (bits - 1) - 1 } : { type: "integer", minimum: 0, maximum: 2 ** bits - 1 };

/**
 * The typed arrays of numbers with the codec `typed-array`, by the name of the type. The items of an
 * integer type have the range of the type, so a value out of the range fails the check of an input.
 *
 * Bytes (a `Uint8Array`) have the same form: a list of integers from 0 to 255. This form is
 * approximately 3 times larger than base64 text. But a base64 text is also a string, so in a union,
 * for example `string | Uint8Array`, the procedure cannot know which member the caller gives. A list
 * is not a string, so each member of such a union stays available.
 */
export const TYPED_ARRAYS: ReadonlyMap<string, TypedArrayType> = new Map([
  ["Int8Array", { items: integers(8, true), from: (items) => Int8Array.from(items) }],
  ["Uint8Array", { items: integers(8, false), from: (items) => Uint8Array.from(items) }],
  ["Uint8ClampedArray", { items: integers(8, false), from: (items) => Uint8ClampedArray.from(items) }],
  ["Int16Array", { items: integers(16, true), from: (items) => Int16Array.from(items) }],
  ["Uint16Array", { items: integers(16, false), from: (items) => Uint16Array.from(items) }],
  ["Int32Array", { items: integers(32, true), from: (items) => Int32Array.from(items) }],
  ["Uint32Array", { items: integers(32, false), from: (items) => Uint32Array.from(items) }],
  ["Float32Array", { items: { type: "number" }, from: (items) => Float32Array.from(items) }],
  ["Float64Array", { items: { type: "number" }, from: (items) => Float64Array.from(items) }],
]);

/** The typed array of a list, with the type that the keyword `x-procedures-typed-array` of the schema names. */
export function typedArrayOf(name: unknown, items: readonly unknown[]): ArrayLike<number> {
  const type = typeof name === "string" ? TYPED_ARRAYS.get(name) : undefined;
  if (type === undefined) throw new TypeError(`The schema of a typed array names the type ${String(name)}, which has no codec`);
  return type.from(items as readonly number[]);
}
