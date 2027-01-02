/**
 * The codecs of an exports manifest: the JSON form of the values that JSON
 * cannot hold. The keyword `x-procedures-codec` of a schema names the codec (`ExportsCodec`).
 *
 * The loader decodes an input with its schema before the call. So the function gets a `bigint`, a
 * `Map`, a `Set`, a typed array or a number that is not finite. Bytes are a typed array too.
 * `jsonValue()` encodes an output from the value. The codec is in the manifest, so each face of a
 * procedure (in process, HTTP, MCP, the CLI) reads the same JSON form.
 */

import { InvocationError } from "@procedures/client/browser";
import { ERROR_FIELDS } from "./json.js";
import { reachesCodec, resolvedSchema } from "./definitions.js";
import { typedArrayOf } from "./typed-arrays.js";
import { CODEC_KEYWORD, TYPED_ARRAY_KEYWORD, type ExportsCodec, type ExportsJsonSchema, type ExportsManifest } from "./types.js";
import { itemSchema, propertySchema, unionChoice } from "./unions.js";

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

/**
 * A function that gives the decoded form of a value that agrees with a schema. `json` is the JSON form
 * of the value, when the value already has a function or an object of a handle at some positions. The
 * default is the value itself.
 */
export type CodecDecoder = (value: unknown, json?: unknown) => unknown;

/**
 * This function gives the decoder of a schema: it gives the value with the decoded form at each
 * codec. The result is undefined when the schema has no codec, so a call with only JSON values
 * does no work. The decoder copies only the arrays and the objects that change.
 *
 * The decoder takes a value that agrees with the schema. In a union, the value goes to the member that
 * accepts its JSON form and knows the most of its properties (`./unions.ts`). A value that no member
 * accepts stays as it is. The decoder throws `VALIDATION_ERROR` when a member with a codec refuses the
 * value only for a property that the chosen member does not know. `path` is the path of the procedure.
 */
export function codecDecoder(schema: ExportsJsonSchema, defs: Definitions, path: readonly string[] = []): CodecDecoder | undefined {
  if (!reachesCodec(schema, defs)) return undefined;

  const decode = (value: unknown, json: unknown, at: unknown): unknown => {
    const node = resolvedSchema(at, defs);
    // A function is the value of a sub-program, which has no codec
    if (node === undefined || typeof value === "function" || !reachesCodec(node, defs)) return value;
    const codec = node[CODEC_KEYWORD] as ExportsCodec | undefined;
    if (codec === "undefined") return value === null ? undefined : value;
    if (codec === "bigint") return typeof value === "string" ? BigInt(value) : value;
    if (codec === "non-finite") return typeof value === "string" ? Number(value) : value;
    // The check of the schema made the text a valid `date-time`, so the Date is valid
    if (codec === "date") return typeof value === "string" ? new Date(value) : value;
    // A number is its own JSON form for each codec, so no member of a union changes it
    if (typeof value === "number") return value;
    const anyOf = node["anyOf"];
    if (Array.isArray(anyOf)) {
      const { members, fault } = unionChoice(anyOf, json, defs);
      if (fault !== undefined) throw new InvocationError("VALIDATION_ERROR", `The value of ${fault} does not agree with the member of its union that has this property`, [...path]);
      const [member] = members;
      // A value that no member accepts stays as it is: the check of the input refuses it before
      return member === undefined ? value : decode(value, json, member);
    }
    if (Array.isArray(value)) {
      const items = decodeItems(value, Array.isArray(json) ? json : value, node);
      // An `iterable` stays a list: a list is an iterable
      if (codec === "map") return new Map(items as Array<[unknown, unknown]>);
      if (codec === "set") return new Set(items);
      if (codec === "typed-array") return typedArrayOf(node[TYPED_ARRAY_KEYWORD], items);
      return items;
    }
    if (value === null || typeof value !== "object") return value;
    if (codec === "error") return errorOf(value as Record<string, unknown>);
    const form = (json !== null && typeof json === "object" ? json : value) as Record<string, unknown>;
    let copy: Record<string, unknown> | undefined;
    for (const [key, item] of Object.entries(value)) {
      const decoded = decode(item, form[key], propertySchema(node, key));
      if (decoded !== item) (copy ??= { ...(value as Record<string, unknown>) })[key] = decoded;
    }
    return copy ?? value;
  };

  // The items of a list, each with the schema of its position: a member of `prefixItems`, or `items`
  const decodeItems = (value: readonly unknown[], json: readonly unknown[], node: Record<string, unknown>): unknown[] => {
    let copy: unknown[] | undefined;
    for (const [index, item] of value.entries()) {
      const decoded = decode(item, json[index], itemSchema(node, index));
      if (decoded !== item) (copy ??= [...value])[index] = decoded;
    }
    return copy ?? (value as unknown[]);
  };

  return (value, json = value) => decode(value, json, schema);
}
