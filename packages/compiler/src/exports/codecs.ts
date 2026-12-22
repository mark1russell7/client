/**
 * The codecs of an exports manifest: the JSON form of the values that JSON
 * cannot hold. The keyword `x-procedures-codec` of a schema names the codec (`ExportsCodec`).
 *
 * The loader decodes an input with its schema before the call. So the function gets a `bigint`, a
 * `Map`, a `Set`, a typed array or a number that is not finite. Bytes are a typed array too.
 * `jsonValue()` encodes an output from the value. The codec is in the manifest, so each face of a
 * procedure (in process, HTTP, MCP, the CLI) reads the same JSON form.
 */

import * as z from "zod";
import { ERROR_FIELDS } from "./json.js";
import { reachesNode, resolvedSchema, withDefinitions } from "./definitions.js";
import { CODEC_KEYWORD, PROGRAM_KEYWORD, TYPED_ARRAY_KEYWORD, type ExportsCodec, type ExportsJsonSchema, type ExportsManifest } from "./types.js";

type Definitions = ExportsManifest["$defs"];

/** The pattern of the JSON form of a bigint: a decimal integer, with no plus sign and no leading zero. */
export const BIGINT_PATTERN = "^-?(0|[1-9][0-9]*)$";

/**
 * The JSON forms of the numbers that are not finite, as in the JSON mapping of protobuf. `String()`
 * of each such number gives its form. `Number()` of each form gives the number again.
 */
export const NON_FINITE_FORMS = ["Infinity", "-Infinity", "NaN"] as const;

/**
 * This function gives the schema of a number with the codec `non-finite`. The schema accepts a
 * finite number, or the string form of a number that is not finite. A union of a number and a
 * string decodes the string `"NaN"` with its first member that accepts it.
 */
export function nonFiniteNumberSchema(): ExportsJsonSchema {
  return { anyOf: [{ type: "number" }, { enum: [...NON_FINITE_FORMS], [CODEC_KEYWORD]: "non-finite" }] };
}

/** The most items that a procedure reads from a lazy sequence: the `maxItems` of the codec `iterated`. */
export const MAX_ITERATED_ITEMS = 100_000;

/**
 * This function gives the schema of an `Error`: the codec `error`. The fields are a fixed list, so no other
 * property of an error, for example the headers of a request, goes into an output.
 */
export function errorSchema(): ExportsJsonSchema {
  return {
    type: "object",
    properties: {
      name: { type: "string", description: "The name of the class of the error, for example TypeError." },
      message: { type: "string" },
      code: { type: ["string", "number"], description: "The code of the error, for example ENOENT." },
      errno: { type: ["string", "number"], description: "The number of the error of the system." },
      errcode: { type: "number", description: "The extended result code of SQLite." },
      cause: { description: "The cause: a record of the same form for an error, or a text, a number or a boolean." },
    },
    required: ["name", "message"],
    [CODEC_KEYWORD]: "error",
  };
}

/**
 * This function gives an `Error` from its JSON form. A cause with a name and a message is an `Error` too.
 * The stack of the new error is the stack of the host, so it does not go into an output.
 */
function errorOf(form: Record<string, unknown>): Error {
  const { cause } = form;
  const isError = cause !== null && typeof cause === "object" && "name" in cause && typeof cause.name === "string" && "message" in cause && typeof cause.message === "string";
  const made = new Error(String(form["message"]), cause === undefined ? {} : { cause: isError ? errorOf(cause as Record<string, unknown>) : cause });
  made.name = String(form["name"]);
  return Object.assign(made, Object.fromEntries(ERROR_FIELDS.filter((field) => form[field] !== undefined).map((field) => [field, form[field]])));
}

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
function typedArrayOf(name: unknown, items: readonly unknown[]): ArrayLike<number> {
  const type = typeof name === "string" ? TYPED_ARRAYS.get(name) : undefined;
  if (type === undefined) throw new TypeError(`The schema of a typed array names the type ${String(name)}, which has no codec`);
  return type.from(items as readonly number[]);
}

/** The results of `reachesCodec()`, by schema: a schema object belongs to one manifest. */
const REACHES = new WeakMap<object, boolean>();

/**
 * True when a schema has a codec, also through its definitions. The search does not go into a
 * sub-program: the loader gives a function at its position, and the program decodes its own result.
 */
export function reachesCodec(schema: unknown, defs: Definitions): boolean {
  return reachesNode(schema, defs, (node) => CODEC_KEYWORD in node, REACHES, (node) => PROGRAM_KEYWORD in node);
}

/** A function that gives the decoded form of a value that agrees with a schema. */
export type CodecDecoder = (value: unknown) => unknown;

/**
 * This function gives the decoder of a schema: it gives the value with the decoded form at each
 * codec. The result is undefined when the schema has no codec, so a call with only JSON values
 * does no work. The decoder copies only the arrays and the objects that change.
 *
 * The decoder takes a value that agrees with the schema. In a union, the value goes to the first
 * member whose schema accepts it, as the order of the members in the type.
 */
export function codecDecoder(schema: ExportsJsonSchema, defs: Definitions): CodecDecoder | undefined {
  if (!reachesCodec(schema, defs)) return undefined;
  // The schema of each member of a union, made at the first value that needs it
  const members = new Map<object, z.ZodType>();
  const accepts = (member: object, value: unknown): boolean => {
    let compiled = members.get(member);
    if (compiled === undefined) {
      compiled = z.fromJSONSchema(withDefinitions(member as ExportsJsonSchema, defs) as never) as z.ZodType;
      members.set(member, compiled);
    }
    return compiled.safeParse(value).success;
  };

  const decode = (value: unknown, at: unknown): unknown => {
    const node = resolvedSchema(at, defs);
    if (node === undefined || !reachesCodec(node, defs)) return value;
    const codec = node[CODEC_KEYWORD] as ExportsCodec | undefined;
    if (codec === "bigint") return typeof value === "string" ? BigInt(value) : value;
    if (codec === "non-finite") return typeof value === "string" ? Number(value) : value;
    // The check of the schema made the text a valid `date-time`, so the Date is valid
    if (codec === "date") return typeof value === "string" ? new Date(value) : value;
    // A number is its own JSON form for each codec, so no member of a union changes it
    if (typeof value === "number") return value;
    const anyOf = node["anyOf"];
    if (Array.isArray(anyOf)) {
      const member = (anyOf as unknown[]).find((item) => item !== null && typeof item === "object" && accepts(item, value));
      return member === undefined ? value : decode(value, member);
    }
    if (Array.isArray(value)) {
      const items = decodeItems(value, node);
      // An `iterable` stays a list: a list is an iterable
      if (codec === "map") return new Map(items as Array<[unknown, unknown]>);
      if (codec === "set") return new Set(items);
      if (codec === "typed-array") return typedArrayOf(node[TYPED_ARRAY_KEYWORD], items);
      return items;
    }
    if (value === null || typeof value !== "object") return value;
    if (codec === "error") return errorOf(value as Record<string, unknown>);
    const properties = (node["properties"] ?? {}) as Record<string, unknown>;
    const additional = node["additionalProperties"];
    let copy: Record<string, unknown> | undefined;
    for (const [key, item] of Object.entries(value)) {
      const decoded = decode(item, Object.hasOwn(properties, key) ? properties[key] : additional);
      if (decoded !== item) (copy ??= { ...(value as Record<string, unknown>) })[key] = decoded;
    }
    return copy ?? value;
  };

  // The items of a list, each with the schema of its position: a member of `prefixItems`, or `items`
  const decodeItems = (value: readonly unknown[], node: Record<string, unknown>): unknown[] => {
    const prefix = Array.isArray(node["prefixItems"]) ? (node["prefixItems"] as unknown[]) : [];
    let copy: unknown[] | undefined;
    for (const [index, item] of value.entries()) {
      const decoded = decode(item, index < prefix.length ? prefix[index] : node["items"]);
      if (decoded !== item) (copy ??= [...value])[index] = decoded;
    }
    return copy ?? (value as unknown[]);
  };

  return (value) => decode(value, schema);
}
