/**
 * The fields of a procedure input, as a command line sees them.
 *
 * This module reads the field types of an input schema from its JSON Schema, converts the text of
 * the command line to those types, and merges repeated values. The schema validates the result.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { jsonSchemaOf, type ProcedureSchema } from "@procedures/client";
import type { OutputFormat } from "./format.js";

/**
 * CLI metadata that can be attached to procedures via .meta()
 */
export interface CLIMeta {
  /** Description for help text */
  description?: string;
  /** Field names that are positional args (in order). An array field that is last takes the rest. */
  args?: string[];
  /** Short flag mappings: { fieldName: "f" } */
  shorts?: Record<string, string>;
  /** More long names of the flag of a field, without "--": { allowFields: ["allow-field"] } */
  aliases?: Record<string, string[]>;
  /** The text between the items of an array field in one flag value: { only: "," } reads --only=a,b */
  separators?: Record<string, string>;
  /** Output format hint */
  output?: OutputFormat;
  /** Whether to prompt for missing required fields */
  interactive?: boolean;
}

/**
 * The kinds of field the CLI can convert to. "any" is a field with no usable type: its value is
 * JSON when it parses as JSON, and text otherwise.
 */
export type FieldKind =
  | "string"
  | "number"
  | "bigint"
  | "boolean"
  | "enum"
  | "literal"
  | "date"
  | "array"
  | "record"
  | "object"
  | "union"
  | "any";

/**
 * The type of a schema field, as the CLI sees it
 */
export interface FieldType {
  kind: FieldKind;
  /** The item type of an array */
  item?: FieldType;
  /** The types of the first items of an array, by their place. `item` is the type of each item after them. */
  places?: readonly FieldType[];
  /** The value type of a record */
  value?: FieldType;
  /** The member types of a union */
  options?: FieldType[];
  /** The values of an enum */
  values?: readonly string[];
  /** The value of a literal */
  literal?: unknown;
  /** True when the field also takes null. The word `null` then gives null, except in a field that takes text. */
  nullable?: boolean;
  /** True for a date that the schema takes as a `Date`, not as text. */
  instance?: boolean;
}

/**
 * This function gives the value of a key that the record itself has. A name such as `constructor`
 * is on each object of JavaScript, so a plain read gives a value that nobody put there.
 */
export function ownValue<T>(record: Readonly<Record<string, T>> | undefined, key: string): T | undefined {
  return record && Object.hasOwn(record, key) ? record[key] : undefined;
}

/** This function tells whether the value of a type is only true or false. A flag of such a field needs no value. */
export function isBooleanType(type: FieldType): boolean {
  return type.kind === "boolean" || (type.kind === "literal" && typeof type.literal === "boolean");
}

/** This function gives the type of the item at a place of an array. The first place is 0. */
export function itemTypeAt(type: FieldType, place: number): FieldType {
  return type.places?.[place] ?? type.item ?? { kind: "any" };
}

/**
 * Extracted schema field info for help generation
 */
export interface SchemaFieldInfo {
  name: string;
  /** The display name of the type, for the help text */
  type: string;
  /** The type the CLI converts values to */
  fieldType: FieldType;
  required: boolean;
  description: string | undefined;
  defaultValue: unknown;
  enumValues: readonly string[] | undefined;
}

/**
 * A JSON Schema node, as `jsonSchemaOf()` of the core gives it (draft-07).
 */
interface JsonNode {
  $ref?: string;
  type?: string | string[];
  description?: string;
  default?: unknown;
  enum?: unknown[];
  const?: unknown;
  format?: string;
  items?: JsonNode | JsonNode[];
  additionalItems?: boolean | JsonNode;
  prefixItems?: JsonNode[];
  properties?: Record<string, JsonNode>;
  required?: string[];
  additionalProperties?: boolean | JsonNode;
  anyOf?: JsonNode[];
  oneOf?: JsonNode[];
  allOf?: JsonNode[];
}

/** True for the JSON Schema of `null` (a nullable field is `anyOf: [T, null]`). */
function isNull(node: JsonNode): boolean {
  return node.type === "null" || (node.const === null && node.type === undefined);
}

/** The members of a union, without `null` (a nullable value is the type itself on the CLI). */
function unionMembers(node: JsonNode): JsonNode[] | undefined {
  const members = node.anyOf ?? node.oneOf;
  return members?.filter((member) => !isNull(member));
}

/** The most nodes that one walk of a schema reads. The type of each node after them is `any`. */
const WALK_LIMIT = 10_000;

/** The most levels of one type. The type of each node below them is `any`. */
const DEPTH_LIMIT = 100;

/**
 * One walk of a schema: its root, for the references, and the nodes that the walk can still read.
 * `open` has the references around the node, and `depth` is the count of the levels above it.
 */
interface SchemaWalk {
  readonly root: JsonNode;
  readonly open: Set<string>;
  left: number;
  depth: number;
}

/** This function starts a walk of a schema. */
function walkOf(root: JsonNode): SchemaWalk {
  return { root, open: new Set(), left: WALK_LIMIT, depth: 0 };
}

/**
 * This function gives the node that a reference names, for example `#/definitions/Color`. The
 * words next to the reference, for example the description, go over the words of that node. A
 * reference to no node, to another document or in a circle gives undefined.
 */
function resolveRef(node: JsonNode, walk: SchemaWalk): JsonNode | undefined {
  let current: JsonNode = node;
  while (current.$ref !== undefined) {
    if (walk.left-- <= 0 || !current.$ref.startsWith("#")) return undefined;
    let target: unknown = walk.root;
    for (const part of current.$ref.slice(1).split("/").slice(1)) {
      const name = refPart(part);
      if (!target || typeof target !== "object" || !Object.hasOwn(target, name)) return undefined;
      target = (target as Record<string, unknown>)[name];
    }
    if (!target || typeof target !== "object") return undefined;
    const { $ref: _, ...words } = current;
    current = { ...(target as JsonNode), ...words };
  }
  return current;
}

/** This function gives the name in one part of a reference: a JSON Pointer in a URL. */
function refPart(part: string): string {
  let text = part;
  try {
    text = decodeURIComponent(part);
  } catch {
    // A wrong escape names no node in most schemas: the text stays as it is
  }
  return text.replaceAll("~1", "/").replaceAll("~0", "~");
}

/**
 * The CLI type of a JSON Schema node. A reference gets the type of its node. A schema that holds
 * itself has no end, so a reference inside its own node gets the type `any`.
 */
function fieldTypeOfJson(source: JsonNode | undefined, walk: SchemaWalk): FieldType {
  if (!source || typeof source !== "object" || walk.left-- <= 0 || walk.depth >= DEPTH_LIMIT) {
    return { kind: "any" };
  }
  const reference = source.$ref;
  if (reference !== undefined && walk.open.has(reference)) return { kind: "any" };
  const node = resolveRef(source, walk);
  if (!node) return { kind: "any" };
  if (reference !== undefined) walk.open.add(reference);
  walk.depth += 1;
  const type = typeOfNode(node, walk);
  walk.depth -= 1;
  if (reference !== undefined) walk.open.delete(reference);
  const takesNull = (node.anyOf ?? node.oneOf)?.some(isNull) === true || (Array.isArray(node.type) && node.type.includes("null"));
  // In a field that takes text, the word null is text
  return takesNull && !takesText(type) && type.kind !== "any" ? { ...type, nullable: true } : type;
}

/** This function tells whether a type takes each text as it is. */
function takesText(type: FieldType): boolean {
  return type.kind === "string" || type.kind === "date" || (type.kind === "union" && (type.options ?? []).some(takesText));
}

/** The CLI type of a node that is no reference, without the mark of null. */
function typeOfNode(node: JsonNode, walk: SchemaWalk): FieldType {
  const members = unionMembers(node);
  if (members) {
    if (members.length === 1) return fieldTypeOfJson(members[0], walk);
    // A union of string constants is an enum on the CLI
    if (members.length > 1 && members.every((member) => typeof member.const === "string")) {
      return { kind: "enum", values: members.map((member) => member.const as string) };
    }
    return { kind: "union", options: members.map((member) => fieldTypeOfJson(member, walk)) };
  }
  if (node.allOf?.length === 1) {
    return fieldTypeOfJson(node.allOf[0], walk);
  }
  if (Array.isArray(node.enum)) {
    return node.enum.every((value) => typeof value === "string")
      ? { kind: "enum", values: node.enum as string[] }
      : { kind: "any" };
  }
  if ("const" in node && node.const !== undefined) {
    return { kind: "literal", literal: node.const };
  }
  // A name that is in the list two times is one type: each name walks the nodes below it
  const types = Array.isArray(node.type) ? [...new Set(node.type)].filter((type) => type !== "null") : node.type ? [node.type] : [];
  if (types.length > 1) {
    return { kind: "union", options: types.map((type) => fieldTypeOfJson({ ...node, type }, walk)) };
  }
  switch (types[0]) {
    case "string":
      return node.format === "date-time" || node.format === "date" ? { kind: "date" } : { kind: "string" };
    case "number":
    case "integer":
      return { kind: "number" };
    case "boolean":
      return { kind: "boolean" };
    case "array": {
      // A tuple: draft 7 has a list in `items`, and draft 2020-12 has `prefixItems`
      const places = node.prefixItems ?? (Array.isArray(node.items) ? node.items : undefined);
      const rest = Array.isArray(node.items) ? node.additionalItems : node.items;
      const item = fieldTypeOfJson(typeof rest === "object" ? rest : undefined, walk);
      return places ? { kind: "array", item, places: places.map((place) => fieldTypeOfJson(place, walk)) } : { kind: "array", item };
    }
    case "object": {
      const extra = node.additionalProperties;
      const hasFields = node.properties && Object.keys(node.properties).length > 0;
      if (!hasFields && extra && typeof extra === "object") {
        return { kind: "record", value: fieldTypeOfJson(extra, walk) };
      }
      return { kind: "object" };
    }
    default:
      return { kind: "any" };
  }
}

/**
 * The JSON Schema of a procedure schema (or a JSON Schema itself, as the manifest stores it).
 * `io` selects the input or the output form of a procedure schema.
 */
function asJsonSchema(schema: unknown, io: "input" | "output" = "input"): JsonNode | undefined {
  if (!schema || typeof schema !== "object") {
    return undefined;
  }
  // A JSON Schema already (from the manifest): it has no validator
  const props = schema as Record<string, unknown>;
  if (!("~standard" in props) && typeof props["safeParse"] !== "function" && typeof props["parse"] !== "function") {
    return schema as JsonNode;
  }
  return jsonSchemaOf(schema as ProcedureSchema, { io }) as JsonNode | undefined;
}

/**
 * The CLI type of a schema: a procedure schema (a Standard Schema such as zod 4) or its JSON
 * Schema. The type comes from the JSON Schema, so every schema library works. (Before, the
 * parser read the private fields of zod 3.)
 */
export function fieldTypeOf(schema: unknown): FieldType {
  const json = asJsonSchema(schema);
  return json ? withNativeTypes(fieldTypeOfJson(json, walkOf(json)), schema) : { kind: "any" };
}

/** The part of the definition of a Zod schema that tells its kind, the schema that it wraps and the schemas in it. */
interface ZodDefinition {
  type?: unknown;
  innerType?: unknown;
  in?: unknown;
  shape?: unknown;
  /** The schema of the items of an array */
  element?: unknown;
  /** The schemas of the places of a tuple, and the schema of each item after them */
  items?: readonly unknown[];
  rest?: unknown;
  /** The schema of the values of a record */
  valueType?: unknown;
  /** The members of a union */
  options?: readonly unknown[];
}

/**
 * This function gives the definition of a Zod schema below its wrappers, for example below
 * `optional()`. `nullable` tells whether one of the wrappers takes null.
 */
function zodDefinition(schema: unknown): { def: ZodDefinition; nullable: boolean } | undefined {
  let current = schema as { _zod?: { def?: ZodDefinition } } | undefined;
  let nullable = false;
  for (let depth = 0; depth < 32; depth++) {
    const def = current?._zod?.def;
    if (!def) return undefined;
    nullable ||= def.type === "nullable";
    const inner = def.innerType ?? (def.type === "pipe" ? def.in : undefined);
    if (!inner) return { def, nullable };
    current = inner as { _zod?: { def?: ZodDefinition } };
  }
  return undefined;
}

/** This function gives the members of a Zod union that take more than null. */
function zodMembers(def: ZodDefinition): unknown[] {
  return (def.options ?? []).filter((option) => zodDefinition(option)?.def.type !== "null");
}

/**
 * This function puts the types that JSON Schema cannot tell into the type of a schema: a `bigint`
 * and a `Date`. JSON has neither, so the JSON Schema of such a schema is empty. The function also
 * reads the items of an array, the values of a record and the members of a union. A type with no
 * such part comes back as the same object. The walk ends with the type, and the type has a limit.
 */
function withNativeTypes(type: FieldType, schema: unknown): FieldType {
  const found = zodDefinition(schema);
  if (!found) return type;
  const { def, nullable } = found;
  const native = (own: FieldType): FieldType => (nullable ? { ...own, nullable: true } : own);
  if (def.type === "bigint") return native({ kind: "bigint" });
  if (def.type === "date") return native({ kind: "date", instance: true });
  if (def.type === "union") {
    const members = zodMembers(def);
    if (members.length === 1) {
      const one = withNativeTypes(type, members[0]);
      return one === type || members.length === def.options?.length ? one : { ...one, nullable: true };
    }
    const options = type.kind === "union" && type.options?.length === members.length ? type.options : [];
    const next = options.map((option, index) => withNativeTypes(option, members[index]));
    return next.some((option, index) => option !== options[index]) ? { ...type, options: next } : type;
  }
  if (type.kind === "record" && type.value) {
    const value = withNativeTypes(type.value, def.valueType);
    return value === type.value ? type : { ...type, value };
  }
  if (type.kind === "array" && type.item) {
    const item = withNativeTypes(type.item, def.type === "tuple" ? def.rest : def.element);
    const places = type.places?.map((place, index) => withNativeTypes(place, def.items?.[index]));
    if (item === type.item && (places ?? []).every((place, index) => place === type.places?.[index])) return type;
    return places ? { ...type, item, places } : { ...type, item };
  }
  return type;
}

/** This function gives the shapes of the objects of a Zod schema, in the order of `objectNodes()`: the object, or the members of a union. */
function zodShapes(schema: unknown, left = { count: WALK_LIMIT }): Record<string, unknown>[] {
  const def = left.count-- > 0 ? zodDefinition(schema)?.def : undefined;
  if (!def) return [];
  if (def.type === "union") return zodMembers(def).flatMap((member) => zodShapes(member, left));
  // An object with no fields stays in the list, because `objectNodes()` has it too
  return def.shape ? [def.shape as Record<string, unknown>] : [];
}

/**
 * This function gives the type of a field that JSON Schema cannot tell, from the objects that have
 * the field. `shapes` has the Zod shape of each object at the same place. A field with no `bigint`
 * and no `Date` gives undefined.
 */
function nativeFieldType(name: string, objects: readonly JsonNode[], shapes: readonly Record<string, unknown>[], walk: SchemaWalk): FieldType | undefined {
  if (shapes.length !== objects.length) return undefined;
  const types = new Map<string, FieldType>();
  let native = false;
  for (const [index, object] of objects.entries()) {
    const shape = shapes[index]!;
    if (!object.properties || !Object.hasOwn(object.properties, name) || !Object.hasOwn(shape, name)) continue;
    const plain = fieldTypeOfJson(object.properties[name], walk);
    const type = withNativeTypes(plain, shape[name]);
    native ||= type !== plain;
    types.set(JSON.stringify(type), type);
  }
  if (!native) return undefined;
  const options = [...types.values()];
  return options.length === 1 ? options[0] : { kind: "union", options };
}

/**
 * The display name of a type, for the help text
 */
export function typeName(type: FieldType): string {
  switch (type.kind) {
    case "array":
      return type.places ? `[${type.places.map(typeName).join(", ")}]` : `${typeName(type.item ?? { kind: "any" })}[]`;
    case "record":
      return "key=value";
    case "object":
    case "any":
      return "json";
    case "union":
      return (type.options ?? []).map(typeName).join("|");
    case "literal":
      return JSON.stringify(type.literal);
    default:
      return type.kind;
  }
}

/**
 * Extract field information from a schema: a procedure schema or its JSON Schema. A schema that
 * is not an object (or that has no JSON Schema) gives no fields: the CLI then passes its flags
 * through. A union of objects gives the fields of all its members. A field of a union is required
 * only when each member requires it.
 */
export function extractSchemaFields(schema: unknown): SchemaFieldInfo[] {
  const json = asJsonSchema(schema);
  if (!json) return [];
  const walk = walkOf(json);
  const objects = objectNodes(json, walk);
  const shapes = zodShapes(schema);
  // The second read of the same nodes has a limit of its own
  const nativeWalk = walkOf(json);
  const fields: SchemaFieldInfo[] = [];
  for (const name of new Set(objects.flatMap((object) => Object.keys(object.properties ?? {})))) {
    const nodes = objects
      .map((object) => (object.properties && Object.hasOwn(object.properties, name) ? object.properties[name] : undefined))
      // The schema `true` takes each value
      .map((node) => ((node as unknown) === true ? {} : node))
      .filter((node) => node !== undefined && node !== null && typeof node === "object")
      .map((node) => resolveRef(node, walk) ?? {});
    if (nodes.length === 0) continue;
    const field = mergedNode(nodes, nodes.length === objects.length);
    const fieldType = nativeFieldType(name, objects, shapes, nativeWalk) ?? fieldTypeOfJson(field, walk);
    const description = field.description ?? unionMembers(field)?.find((member) => member.description)?.description;
    fields.push({
      name,
      type: fieldType.kind === "enum" ? "enum" : typeName(fieldType),
      fieldType,
      required: field.default === undefined && objects.every((object) => object.required?.includes(name) === true),
      description,
      defaultValue: field.default,
      enumValues: fieldType.kind === "enum" ? fieldType.values : undefined,
    });
  }
  return fields;
}

/** This function gives the objects with fields of an input schema: the schema, or the members of a union. */
function objectNodes(source: JsonNode, walk: SchemaWalk): JsonNode[] {
  if (!source || typeof source !== "object" || walk.left-- <= 0) return [];
  const node = resolveRef(source, walk);
  if (!node) return [];
  if (node.properties) return [node];
  return (unionMembers(node) ?? []).flatMap((member) => objectNodes(member, walk));
}

/**
 * This function gives one node for a field that more than one member of a union has. The node is a
 * union of the different types. It keeps a default only when `all` members have the same one.
 */
function mergedNode(nodes: readonly JsonNode[], all: boolean): JsonNode {
  const first = nodes[0]!;
  const sameDefault = all && nodes.every((node) => JSON.stringify(node.default) === JSON.stringify(first.default));
  const description = nodes.find((node) => node.description !== undefined)?.description;
  const types = new Map<string, JsonNode>();
  for (const node of nodes) {
    const { description: _, default: __, ...type } = node;
    types.set(JSON.stringify(type), type);
  }
  const type: JsonNode = types.size === 1 ? [...types.values()][0]! : { anyOf: [...types.values()] };
  return {
    ...type,
    ...(description !== undefined ? { description } : {}),
    ...(sameDefault && first.default !== undefined ? { default: first.default } : {}),
  };
}

/**
 * This function tells whether an input schema takes a field that it does not name, as a loose
 * object or a record does. A schema that gives no fields is open.
 */
export function takesOtherFields(schema: unknown): boolean {
  const json = asJsonSchema(schema);
  const objects = json ? objectNodes(json, walkOf(json)) : [];
  return objects.length === 0 || objects.some((object) => object.additionalProperties !== undefined && object.additionalProperties !== false);
}

// =============================================================================
// Conversion of CLI text to the field types
// =============================================================================

/** The result of a conversion: the value, or a message for the user */
export type Converted = { ok: true; value: unknown } | { ok: false; error: string };

// The digits before the point and the digits after it are two groups, so each text has one match
const NUMBER_TEXT = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$|^0[xX][0-9a-fA-F]+$/;
const SAFE_INTEGER_LIMIT = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * Text as a JSON value, when it is JSON. A whole number that a JavaScript number cannot hold
 * exactly stays text. Anything that is not JSON stays text.
 */
function jsonOrText(text: string): unknown {
  const trimmed = text.trim();
  if (/^-?\d+$/.test(trimmed)) {
    const big = BigInt(trimmed);
    if (big > SAFE_INTEGER_LIMIT || big < -SAFE_INTEGER_LIMIT) {
      return text;
    }
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return text;
  }
}

/**
 * This function converts the values of JSON that stand for a `bigint` or a `Date`: JSON has neither.
 * A whole number or its text gives a `bigint`, and a text gives a `Date`. In a union, a value that one
 * member takes stays as it is, and each other value goes to the first member that takes it after the
 * conversion. Each other value stays as it is.
 */
function fromJson(value: unknown, type: FieldType, place = 0): unknown {
  if (type.kind === "array" && Array.isArray(value)) return value.map((one, index) => fromJson(one, itemTypeAt(type, place + index)));
  if (type.kind === "record" && type.value && value && typeof value === "object" && !Array.isArray(value)) {
    const item = type.value;
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, fromJson(one, item)]));
  }
  if (type.kind === "bigint" && (Number.isSafeInteger(value) || (typeof value === "string" && /^[-+]?\d+$/.test(value)))) return BigInt(value as number | string);
  if (type.kind === "date" && type.instance && typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date;
  }
  if (type.kind === "union" && !takes(type, value)) {
    for (const option of datesLast(type.options ?? [])) {
      const converted = fromJson(value, option);
      if (takes(option, converted)) return converted;
    }
  }
  return value;
}

/** This function tells whether a value has the form of a type. `place` is the place of the first item of an array. */
function takes(type: FieldType, value: unknown, place = 0): boolean {
  if (value === null && type.nullable) return true;
  switch (type.kind) {
    case "array":
      return Array.isArray(value) && value.every((one, index) => takes(itemTypeAt(type, place + index), one));
    case "record":
      return isRecord(value) && Object.values(value).every((one) => takes(type.value ?? { kind: "any" }, one));
    case "object":
      return isRecord(value);
    case "date":
      return type.instance ? value instanceof Date : typeof value === "string";
    case "enum":
      return type.values?.includes(value as string) ?? typeof value === "string";
    case "literal":
      return value === type.literal;
    case "union":
      return (type.options ?? []).some((option) => takes(option, value));
    case "any":
      return true;
    default:
      return typeof value === type.kind;
  }
}

/** This function tells whether a type is a `Date`, or a list, a record or a union with a `Date` in it. */
function holdsDate(type: FieldType): boolean {
  if (type.kind === "date") return type.instance === true;
  return [type.item, type.value, ...(type.places ?? []), ...(type.options ?? [])].some((part) => part !== undefined && holdsDate(part));
}

/**
 * This function puts the members of a union that hold a `Date` after the other members, and keeps the
 * order in each part. JavaScript reads most texts as a date, for example "5".
 */
function datesLast(options: readonly FieldType[]): FieldType[] {
  return [...options.filter((one) => !holdsDate(one)), ...options.filter(holdsDate)];
}

/**
 * This function gives the number of a text, or undefined when a JavaScript number cannot hold it: a
 * number with no end, or a whole number that loses digits.
 */
function exactNumber(text: string): number | undefined {
  const value = Number(text);
  if (!Number.isFinite(value)) return undefined;
  if (Number.isSafeInteger(value) || !/^[-+]?\d+$|^0[xX]/.test(text)) return value;
  const whole = BigInt(text.replace(/^\+/, ""));
  // The second form is the text that JavaScript itself writes for the number
  return whole === BigInt(value) || whole.toString() === String(value) ? value : undefined;
}

/**
 * Convert the CLI text of one value to a field type. `place` is the place of the value in an
 * array field: a tuple has a type for each place.
 */
export function convertValue(text: string, type: FieldType, label: string, place = 0): Converted {
  if (type.nullable && text.trim() === "null" && !type.values?.includes(text)) return { ok: true, value: null };
  switch (type.kind) {
    case "date": {
      if (!type.instance) return { ok: true, value: text };
      const date = new Date(text);
      return Number.isNaN(date.getTime()) ? { ok: false, error: `${label} needs a date, not "${text}"` } : { ok: true, value: date };
    }
    case "string":
      return { ok: true, value: text };
    case "enum":
      return { ok: true, value: text };
    case "number": {
      if (!NUMBER_TEXT.test(text.trim())) {
        return { ok: false, error: `${label} needs a number, not "${text}"` };
      }
      const number = exactNumber(text.trim());
      if (number === undefined) {
        return { ok: false, error: `${label} needs a number that JavaScript can hold exactly, not "${text}"` };
      }
      return { ok: true, value: number };
    }
    case "bigint":
      // BigInt("") is 0, so an empty text needs its own check
      if (text.trim() !== "") {
        try {
          return { ok: true, value: BigInt(text) };
        } catch {
          // The text is no whole number
        }
      }
      return { ok: false, error: `${label} needs a whole number, not "${text}"` };
    case "boolean":
      if (text === "true") return { ok: true, value: true };
      if (text === "false") return { ok: true, value: false };
      return { ok: false, error: `${label} needs true or false, not "${text}"` };
    case "literal": {
      const literal = type.literal;
      if (typeof literal === "number") return convertValue(text, { kind: "number" }, label);
      if (typeof literal === "boolean") return convertValue(text, { kind: "boolean" }, label);
      return { ok: true, value: text };
    }
    case "array": {
      const item = itemTypeAt(type, place);
      if (text.trimStart().startsWith("[")) {
        const parsed = jsonOrText(text);
        if (Array.isArray(parsed)) {
          return { ok: true, value: fromJson(parsed, type, place) };
        }
      }
      const converted = convertValue(text, item, label);
      return converted.ok ? { ok: true, value: [converted.value] } : converted;
    }
    case "record": {
      if (text.trimStart().startsWith("{")) {
        const parsed = jsonOrText(text);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return { ok: true, value: fromJson(parsed, type) };
        }
        return { ok: false, error: `${label} needs key=value or a JSON object` };
      }
      const eq = text.indexOf("=");
      if (eq <= 0) {
        return { ok: false, error: `${label} needs key=value, not "${text}"` };
      }
      const converted = convertValue(text.slice(eq + 1), type.value ?? { kind: "any" }, label);
      return converted.ok ? { ok: true, value: { [text.slice(0, eq)]: converted.value } } : converted;
    }
    case "object": {
      const parsed = jsonOrText(text);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return { ok: true, value: parsed };
      }
      return { ok: false, error: `${label} needs a JSON object, not "${text}"` };
    }
    case "union": {
      const options = type.options ?? [];
      // Zod tries the members in order: a member that takes text takes the text as it is
      for (const option of options) {
        if (option.kind === "string" || (option.kind === "date" && !option.instance)) return { ok: true, value: text };
        if (option.kind === "enum" && option.values?.includes(text)) return { ok: true, value: text };
        if (option.kind === "literal" && String(option.literal) === text) {
          return { ok: true, value: option.literal };
        }
      }
      // A JSON list or a JSON object goes to the member that takes it, before a `Date` reads its text
      if (/^\s*[[{]/.test(text)) {
        const converted = fromJson(jsonOrText(text), type);
        if (typeof converted === "object" && takes(type, converted)) return { ok: true, value: converted };
      }
      for (const option of datesLast(options)) {
        if (option.kind === "enum" || option.kind === "literal") continue;
        const converted = convertValue(text, option, label);
        if (converted.ok) return converted;
      }
      return { ok: true, value: jsonOrText(text) };
    }
    case "any":
    default:
      return { ok: true, value: jsonOrText(text) };
  }
}

/**
 * This function converts one flag value to the items of an array field. The separator is between
 * the items. The function removes the spaces around an item, and an empty item is no item. A JSON
 * array stays as it is, so an item can hold the separator. `place` is the place of the first item.
 */
export function convertList(text: string, type: FieldType, separator: string, label: string, place = 0): Converted {
  if (text.trimStart().startsWith("[")) {
    const parsed = jsonOrText(text);
    if (Array.isArray(parsed)) return { ok: true, value: fromJson(parsed, type, place) };
  }
  const parts = text.split(separator).map((part) => part.trim()).filter((part) => part.length > 0);
  if (parts.length === 0) return { ok: false, error: `${label} needs one value or more` };
  const items: unknown[] = [];
  for (const part of parts) {
    const converted = convertValue(part, itemTypeAt(type, place + items.length), label);
    if (!converted.ok) return converted;
    items.push(converted.value);
  }
  return { ok: true, value: items };
}

/**
 * This function gives the text of the problem of a converted value. A problem is a value that is
 * not in the list of its enum, or that is not its literal. The function also reads the items of an array and the values of a
 * record. A value of a union is a problem when no member takes it. `place` is the place of the first item
 * of an array in its field. The function gives undefined when there is no problem.
 */
export function listedProblem(value: unknown, type: FieldType, label: string, place = 0): string | undefined {
  const first = (values: readonly unknown[], typeAt: (index: number) => FieldType): string | undefined => {
    for (const [index, one] of values.entries()) {
      const problem = listedProblem(one, typeAt(index), label);
      if (problem !== undefined) return problem;
    }
    return undefined;
  };
  if (value === null && type.nullable) return undefined;
  switch (type.kind) {
    case "enum":
      return !type.values || type.values.includes(value as string)
        ? undefined
        : `${label} needs one of ${type.values.join(", ")}, not ${JSON.stringify(value)}`;
    case "literal":
      return value === type.literal ? undefined : `${label} needs ${JSON.stringify(type.literal)}, not ${JSON.stringify(value)}`;
    case "array":
      return Array.isArray(value) ? first(value, (index) => itemTypeAt(type, place + index)) : undefined;
    case "record":
      return value && typeof value === "object" ? first(Object.values(value), () => type.value ?? { kind: "any" }) : undefined;
    case "union": {
      const options = type.options ?? [];
      if (value === null || options.length === 0 || options.some((option) => hasKind(value, option) && listedProblem(value, option, label) === undefined)) return undefined;
      return `${label} needs ${options.map(acceptedText).join(" or ")}, not ${JSON.stringify(value)}`;
    }
    default:
      return undefined;
  }
}

/** This function tells whether a converted value has the kind of a type. It does not read a list of values. */
function hasKind(value: unknown, type: FieldType): boolean {
  switch (type.kind) {
    case "string":
    case "enum":
      return typeof value === "string";
    case "date":
      return typeof value === "string" || value instanceof Date;
    case "number":
    case "boolean":
    case "bigint":
      return typeof value === type.kind;
    case "array":
      return Array.isArray(value);
    case "record":
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    default:
      return true;
  }
}

/** This function gives the text of the values that a type takes: the list of an enum, or the name of the type. */
export function acceptedText(type: FieldType): string {
  switch (type.kind) {
    case "enum":
      return type.values?.join("|") ?? "enum";
    case "array":
      return type.places ? `[${type.places.map(acceptedText).join(", ")}]` : `${acceptedText(type.item ?? { kind: "any" })}[]`;
    case "union":
      return (type.options ?? []).map(acceptedText).join("|");
    default:
      return typeName(type);
  }
}

/**
 * Add a converted value to a field that already has one. Arrays collect and records merge,
 * so a repeated flag adds to the field. Other fields take the last value.
 *
 * @deprecated The parse of a command line does not use this function: it adds the values to one
 * list, with no copy for each flag. Version 0.79.0 removes this function.
 */
export function mergeValue(previous: unknown, next: unknown, type: FieldType): unknown {
  if (previous === undefined) {
    return next;
  }
  if (type.kind === "array" && Array.isArray(previous) && Array.isArray(next)) {
    return [...previous, ...next];
  }
  if (
    type.kind === "record" &&
    previous && typeof previous === "object" && !Array.isArray(previous) &&
    next && typeof next === "object" && !Array.isArray(next)
  ) {
    return { ...previous, ...next };
  }
  return next;
}

/**
 * Convert camelCase to kebab-case
 */
export function toKebab(str: string): string {
  return str.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

/**
 * Convert kebab-case to camelCase
 */
export function toCamel(str: string): string {
  return str.replace(/-([a-zA-Z0-9])/g, (_, c: string) => c.toUpperCase());
}

/**
 * A command as the command line sees it: a procedure of a registry (with its input schema), or a
 * description of a procedure (with the fields of its input), for example a manifest of a program.
 */
export interface CommandLike {
  path: readonly string[];
  metadata?: unknown;
  /** The input schema of a procedure of the registry */
  input?: unknown;
  /** The output schema of a procedure of the registry */
  output?: unknown;
  /** True when the procedure gives a stream of items. `--json` then writes one line for each item. */
  streaming?: boolean | undefined;
  /** The fields of the input of a description */
  fields?: readonly SchemaFieldInfo[];
  /** The fields of the result of a description */
  resultFields?: readonly SchemaFieldInfo[];
}

/** This function gives the fields of the input of a command: from its description, or read from its schema. */
export function fieldsOf(command: CommandLike): SchemaFieldInfo[] {
  return command.fields ? [...command.fields] : extractSchemaFields(command.input);
}

/**
 * The fields of the result of a procedure, from its output schema: only for a result that is an
 * object (a union, a stream item or a pass-through schema gives none).
 */
export function resultFieldsOfSchema(output: unknown): SchemaFieldInfo[] {
  // A procedure schema gives its output form. A JSON Schema (of a description) is used as it is.
  const json = asJsonSchema(output, "output");
  if (!json) return [];
  const walk = walkOf(json);
  if (json.type === "object") return extractSchemaFields(json);
  // A number, a string, a boolean or an array: the help shows the one value
  if (typeof json.type === "string" && ["number", "integer", "string", "boolean", "array"].includes(json.type)) {
    const fieldType = fieldTypeOfJson(json, walk);
    return [
      {
        name: "value",
        type: typeName(fieldType),
        fieldType,
        required: true,
        description: json.description,
        defaultValue: undefined,
        enumValues: undefined,
      },
    ];
  }
  return [];
}

/** This function gives the fields of the result of a command: from its description, or read from its output schema. */
export function resultFieldsOf(command: CommandLike): SchemaFieldInfo[] {
  return command.resultFields ? [...command.resultFields] : resultFieldsOfSchema(command.output);
}

/** A field that only the metadata names (the schema has no readable shape) */
export function fieldWithoutSchema(name: string): SchemaFieldInfo {
  return {
    name,
    type: "json",
    fieldType: { kind: "any" },
    required: false,
    description: undefined,
    defaultValue: undefined,
    enumValues: undefined,
  };
}
