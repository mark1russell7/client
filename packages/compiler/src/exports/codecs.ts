/**
 * The codecs of an exports manifest: the JSON form of the values that JSON
 * cannot hold. The keyword `x-procedures-codec` of a schema names the codec (`ExportsCodec`).
 *
 * The loader decodes an input with its schema before the call. So the function gets a `bigint`, a
 * `Map`, a `Set`, a typed array or a number that is not finite. Bytes are a typed array too.
 * `jsonValue()` encodes an output from the value. The codec is in the manifest, so each face of a
 * procedure (in process, HTTP, MCP, the CLI) reads the same JSON form.
 */

import type * as z from "zod";
import { isRecord } from "@mark1russell7/optional/read";
import { ERROR_FIELDS } from "./json.js";
import { reachesNode, resolvedSchema, zodOf } from "./definitions.js";
import { typedArrayOf } from "./typed-arrays.js";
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

/** The names of the fields that each JSON form of an error can have. */
const COMMON_ERROR_FIELDS: ReadonlySet<string> = new Set(["name", "message", "cause", "errors", "stack", ...ERROR_FIELDS]);

/** The fields of a schema with the codec `error` that only its type has, for example `status`, with their schemas. */
function ownErrorFields(node: Record<string, unknown>): Array<[string, unknown]> {
  return Object.entries((node["properties"] ?? {}) as Record<string, unknown>).filter(([name]) => !COMMON_ERROR_FIELDS.has(name));
}

/**
 * This function gives the names of the fields that the errors of a schema have, next to the fields of
 * each error. The result is undefined when no type of the schema extends `Error` with a field.
 */
export function errorFieldsOf(schema: ExportsJsonSchema, defs: Definitions): ReadonlySet<string> | undefined {
  const names = new Set<string>();
  const add = (node: Record<string, unknown>): boolean => {
    if (node[CODEC_KEYWORD] === "error") for (const [name] of ownErrorFields(node)) names.add(name);
    return false;
  };
  reachesNode(schema, defs, add, new WeakMap(), (node) => PROGRAM_KEYWORD in node);
  return names.size === 0 ? undefined : names;
}

/** The classes of the errors of JavaScript, by the name of the class. Each other name gives an `Error`. */
const ERROR_CLASSES: ReadonlyMap<string, ErrorConstructor> = new Map(
  [EvalError, RangeError, ReferenceError, SyntaxError, TypeError, URIError].map((made) => [made.name, made] as const),
);

/** True for the JSON form of an error: a record with a name and a message. */
function isErrorForm(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && typeof value["name"] === "string" && typeof value["message"] === "string";
}

/**
 * This function gives an `Error` from its JSON form, of the class that its name tells. A cause with a name
 * and a message is an `Error` too, and so is each such item of the errors of an `AggregateError`.
 * The stack of the new error is the stack of the host, so it does not go into an output.
 */
function errorOf(form: Record<string, unknown>): Error {
  const { cause, errors } = form;
  const name = String(form["name"]);
  const inner = (value: unknown): unknown => (isErrorForm(value) ? errorOf(value) : value);
  const options = cause === undefined ? {} : { cause: inner(cause) };
  const made = name === "AggregateError" ? new AggregateError(Array.isArray(errors) ? errors.map(inner) : [], String(form["message"]), options) : new (ERROR_CLASSES.get(name) ?? Error)(String(form["message"]), options);
  // The name of a class of JavaScript comes from its prototype
  if (made.name !== name) made.name = name;
  return Object.assign(made, Object.fromEntries(ERROR_FIELDS.filter((field) => form[field] !== undefined).map((field) => [field, form[field]])));
}

/**
 * This function gives the members of a union that can accept a value, without a check of the full value.
 * A member drops out when its JSON type is not the type of the value. It also drops out when a property
 * with a constant value has a different value: such a property tells the members of a union apart.
 */
function candidates(anyOf: readonly unknown[], value: unknown, defs: Definitions): object[] {
  const kind = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  return anyOf.filter((item): item is object => {
    const node = resolvedSchema(item, defs);
    if (node === undefined) return false;
    const type = node["type"];
    if (kind !== "function" && typeof type === "string" && type !== kind) return false;
    if (!isRecord(value) || !isRecord(node["properties"])) return true;
    return Object.entries(node["properties"]).every(([key, property]) => !isRecord(property) || !("const" in property) || !Object.hasOwn(value, key) || value[key] === property["const"]);
  });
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
      compiled = zodOf(member as ExportsJsonSchema, defs);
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
      // The value agrees with the union. So the one candidate accepts it, and a deep value of a
      // recursive union gets no full check at each level. The check of a text is not deep
      const possible = candidates(anyOf, value, defs);
      const member = possible.length === 1 && typeof value === "object" ? possible[0] : possible.find((item) => accepts(item, value));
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
    if (codec === "error") {
      const given = value as Record<string, unknown>;
      const own = ownErrorFields(node).filter(([name]) => given[name] !== undefined);
      return Object.assign(errorOf(given), Object.fromEntries(own.map(([name, property]) => [name, decode(given[name], property)])));
    }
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
