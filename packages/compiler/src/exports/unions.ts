/**
 * The choice of the member of a union for a value. An object schema of a manifest permits other
 * properties, so more than one member can accept one value. The member that knows the most of the
 * properties of the value is the one that the value is for. So the decoder of the codecs and the
 * sub-programs go into the same member.
 */

import * as z from "zod";
import { reachesCodec, resolvedSchema, withDefinitions } from "./definitions.js";
import type { ExportsJsonSchema, ExportsManifest } from "./types.js";

type Definitions = ExportsManifest["$defs"];

/** The member of a union that a value is for. */
export interface UnionChoice {
  /** The members that accept the value and know the most of its properties, in the sequence of the union. */
  readonly members: readonly ExportsJsonSchema[];
  /**
   * The name of a property with a fault. The chosen member does not know the property. A different
   * member knows it, and that member accepts the value but for this property.
   */
  readonly fault?: string;
}

/** The compiled schema of each member, made at the first value that needs it. A schema object belongs to one manifest. */
const COMPILED = new WeakMap<object, z.ZodType>();

/** True when a member of a union accepts a value. */
export function accepts(member: ExportsJsonSchema, value: unknown, defs: Definitions): boolean {
  let compiled = COMPILED.get(member);
  if (compiled === undefined) {
    compiled = compile(member, defs);
    COMPILED.set(member, compiled);
  }
  return compiled.safeParse(value).success;
}

function compile(schema: ExportsJsonSchema, defs: Definitions): z.ZodType {
  return z.fromJSONSchema(withDefinitions(schema, defs) as never) as z.ZodType;
}

/** The counts of one choice, by value and by schema: the same value can get its count through many paths of a recursive union. */
type Counts = Map<object, Map<object, number>>;

/** This function gives the count of the properties of a value that a schema knows, also inside the value. */
export function known(value: unknown, at: unknown, defs: Definitions, counts: Counts = new Map()): number {
  if (value === null || typeof value !== "object") return 0;
  const node = resolvedSchema(at, defs);
  if (node === undefined) return 0;
  let bySchema = counts.get(value);
  if (bySchema === undefined) counts.set(value, (bySchema = new Map()));
  const before = bySchema.get(node);
  if (before !== undefined) return before;
  let count = 0;
  const anyOf = node["anyOf"];
  if (Array.isArray(anyOf)) {
    for (const member of anyOf) count = Math.max(count, known(value, member, defs, counts));
  } else if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) count += known(item, itemSchema(node, index), defs, counts);
  } else {
    for (const [key, item] of Object.entries(value)) {
      const schema = propertySchema(node, key);
      if (schema !== undefined) count += 1 + known(item, schema, defs, counts);
    }
  }
  bySchema.set(node, count);
  return count;
}

/** The schema of an item of a list: the member of `prefixItems` at its position, or `items`. */
export function itemSchema(node: Record<string, unknown>, index: number): unknown {
  const prefix = node["prefixItems"];
  return Array.isArray(prefix) && index < prefix.length ? (prefix[index] as unknown) : node["items"];
}

/** The schema of a property of an object, or of its other properties. The result is undefined for a property that the schema does not know. */
export function propertySchema(node: Record<string, unknown>, key: string): unknown {
  const properties = node["properties"];
  if (properties !== null && typeof properties === "object" && Object.hasOwn(properties, key)) return (properties as Record<string, unknown>)[key];
  const additional = node["additionalProperties"];
  return additional !== null && typeof additional === "object" ? additional : undefined;
}

/**
 * This function chooses the member of a union for a value. The value is JSON, with the calls of its
 * sub-programs as data. The choice has no member when no member accepts the value, and more than one
 * member when the count is equal.
 */
export function unionChoice(anyOf: readonly unknown[], value: unknown, defs: Definitions): UnionChoice {
  const all = anyOf.filter((member): member is ExportsJsonSchema => member !== null && typeof member === "object");
  const accepting = all.filter((member) => accepts(member, value, defs));
  let members = accepting;
  if (accepting.length > 1) {
    const counts: Counts = new Map();
    const scores = accepting.map((member) => known(value, member, defs, counts));
    const best = Math.max(...scores);
    members = accepting.filter((_, index) => scores[index] === best);
  }
  const [chosen] = members;
  const fault = chosen === undefined || accepting.length === all.length ? undefined : hiddenFault(chosen, all.filter((member) => !accepting.includes(member)), value, defs);
  return { members, ...(fault === undefined ? {} : { fault }) };
}

/**
 * The name of a property that the chosen member does not know and whose value is a fault. The
 * function looks at each member that refuses the value and that has a codec at such a property. When
 * that member accepts the value with no rule for these properties, the value is for that member.
 */
function hiddenFault(chosen: ExportsJsonSchema, refusing: readonly ExportsJsonSchema[], value: unknown, defs: Definitions): string | undefined {
  const node = resolvedSchema(chosen, defs);
  if (value === null || typeof value !== "object" || Array.isArray(value) || node === undefined || "anyOf" in node) return undefined;
  const unknown = Object.keys(value).filter((key) => propertySchema(node, key) === undefined);
  if (unknown.length === 0) return undefined;
  for (const member of refusing) {
    const other = resolvedSchema(member, defs);
    const properties = other?.["properties"] as Record<string, unknown> | undefined;
    if (other === undefined || properties === undefined) continue;
    const coded = unknown.filter((key) => Object.hasOwn(properties, key) && reachesCodec(properties[key], defs));
    if (coded.length === 0) continue;
    const free = { ...other, properties: { ...properties, ...Object.fromEntries(coded.map((key) => [key, {}])) } };
    if (compile(free, defs).safeParse(value).success) return coded[0];
  }
  return undefined;
}
