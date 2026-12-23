/**
 * Object Procedures
 *
 * Object manipulation operations for procedure aggregation.
 * The namespace of all these procedures is "client": for example client.get and client.set.
 */

import * as z from "zod";
import { lazySchema } from "../lazy-schema.js";
import { anyOutput, arrayOutput, booleanOutput, recordOutput } from "./outputs.js";
import { defineProcedure, namespace } from "../define.js";
import type { AnyProcedure, Procedure } from "../types.js";
import { PURE_EFFECTS, withEffects } from "../effects.js";

// =============================================================================
// Helpers: own keys only (roadmap R6)
// =============================================================================

/** The path segments that reach a prototype. The registry refuses them in paths too. */
const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * The segments of a dotted path. A segment that reaches a prototype is an error: before,
 * `client.set` with the path `__proto__.x` changed the prototype of its result (roadmap R6).
 */
function segmentsOf(path: string): string[] {
  const parts = path.split(".");
  for (const part of parts) {
    if (PROTOTYPE_KEYS.has(part)) {
      throw new Error(`The path "${path}" has the segment "${part}", which reaches a prototype`);
    }
  }
  return parts;
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** This function sets an own data property: a "__proto__" key of the data stays data. */
function put(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}

// =============================================================================
// Helper: Get nested value by path
// =============================================================================

function getByPath(obj: unknown, path: string): unknown {
  const parts = segmentsOf(path);
  let current: unknown = obj;
  for (const part of parts) {
    // Only own fields: before, "toString" gave a function of the prototype
    if (current === null || typeof current !== "object" || !hasOwn(current, part)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

// =============================================================================
// Helper: Set nested value by path
// =============================================================================

function setByPath(obj: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
  const result = { ...obj };
  const parts = segmentsOf(path);
  let current: Record<string, unknown> = result;

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!;
    if (!hasOwn(current, part) || typeof current[part] !== "object" || current[part] === null) {
      put(current, part, {});
    } else {
      put(current, part, { ...(current[part] as Record<string, unknown>) });
    }
    current = current[part] as Record<string, unknown>;
  }

  const lastPart = parts[parts.length - 1];
  if (lastPart !== undefined) {
    put(current, lastPart, value);
  }
  return result;
}

// =============================================================================
// Get Procedure
// =============================================================================

interface GetInput {
  object: Record<string, unknown>;
  path: string;
  default?: unknown | undefined;
}

const GetInputSchema = lazySchema(() => z.object({
  object: z.record(z.string(), z.unknown()).describe("The object"),
  path: z.string().describe("The path of the field, with dots (for example user.name)"),
  default: z.unknown().optional().describe("The value to give when the path has no value"),
}));

type GetProcedure = Procedure<GetInput, unknown, { description: string; tags: string[] }>;

const getProcedure: GetProcedure = defineProcedure({
  path: ["get"],
  input: GetInputSchema,
  output: anyOutput("The value at the path, or the default"),
  metadata: {
    description: "Get nested value from object by dot-separated path",
    tags: ["core", "object"],
  },
  handler: async (input: GetInput): Promise<unknown> => {
    const value = getByPath(input.object, input.path);
    return value !== undefined ? value : input.default;
  },
});

// =============================================================================
// Set Procedure
// =============================================================================

interface SetInput {
  object: Record<string, unknown>;
  path: string;
  value?: unknown;
}

const SetInputSchema = lazySchema(() => z.object({
  object: z.record(z.string(), z.unknown()).describe("The object"),
  path: z.string().describe("The path of the field, with dots (for example user.name)"),
  value: z.unknown().optional().describe("The value"),
}));

type SetProcedure = Procedure<SetInput, Record<string, unknown>, { description: string; tags: string[] }>;

const setProcedure: SetProcedure = defineProcedure({
  path: ["set"],
  input: SetInputSchema,
  output: recordOutput("The object with the value at the path"),
  metadata: {
    description: "Set nested value in object by dot-separated path (immutable)",
    tags: ["core", "object"],
  },
  handler: async (input: SetInput): Promise<Record<string, unknown>> => {
    return setByPath(input.object, input.path, input.value);
  },
});

// =============================================================================
// Merge Procedure
// =============================================================================

interface MergeInput {
  objects: Record<string, unknown>[];
  deep?: boolean | undefined;
}

const MergeInputSchema = lazySchema(() => z.object({
  objects: z.array(z.record(z.string(), z.unknown())).describe("The objects"),
  deep: z.boolean().optional().describe("Merge nested objects too"),
}));

type MergeProcedure = Procedure<MergeInput, Record<string, unknown>, { description: string; tags: string[] }>;

function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (
      typeof source[key] === "object" &&
      source[key] !== null &&
      !Array.isArray(source[key]) &&
      hasOwn(result, key) &&
      typeof result[key] === "object" &&
      result[key] !== null &&
      !Array.isArray(result[key])
    ) {
      put(result, key, deepMerge(
        result[key] as Record<string, unknown>,
        source[key] as Record<string, unknown>
      ));
    } else {
      put(result, key, source[key]);
    }
  }
  return result;
}

const mergeProcedure: MergeProcedure = defineProcedure({
  path: ["merge"],
  input: MergeInputSchema,
  output: recordOutput("The merged object"),
  metadata: {
    description: "Merge multiple objects (shallow or deep)",
    tags: ["core", "object"],
  },
  handler: async (input: MergeInput): Promise<Record<string, unknown>> => {
    if (input.deep) {
      return input.objects.reduce((acc, obj) => deepMerge(acc, obj), {});
    }
    // Object.assign sets a "__proto__" key of the data as the prototype: spread keeps it data
    return input.objects.reduce<Record<string, unknown>>((acc, obj) => ({ ...acc, ...obj }), {});
  },
});

// =============================================================================
// Keys Procedure
// =============================================================================

interface KeysInput {
  object: Record<string, unknown>;
}

const KeysInputSchema = lazySchema(() => z.object({
  object: z.record(z.string(), z.unknown()).describe("The object"),
}));

type KeysProcedure = Procedure<KeysInput, string[], { description: string; tags: string[] }>;

const keysProcedure: KeysProcedure = defineProcedure({
  path: ["keys"],
  input: KeysInputSchema,
  output: lazySchema(() => z.array(z.string()).describe("The own keys of the object")),
  metadata: {
    description: "Get array of object keys",
    tags: ["core", "object"],
  },
  handler: async (input: KeysInput): Promise<string[]> => {
    return Object.keys(input.object);
  },
});

// =============================================================================
// Values Procedure
// =============================================================================

interface ValuesInput {
  object: Record<string, unknown>;
}

const ValuesInputSchema = lazySchema(() => z.object({
  object: z.record(z.string(), z.unknown()).describe("The object"),
}));

type ValuesProcedure = Procedure<ValuesInput, unknown[], { description: string; tags: string[] }>;

const valuesProcedure: ValuesProcedure = defineProcedure({
  path: ["values"],
  input: ValuesInputSchema,
  output: arrayOutput("The own values of the object"),
  metadata: {
    description: "Get array of object values",
    tags: ["core", "object"],
  },
  handler: async (input: ValuesInput): Promise<unknown[]> => {
    return Object.values(input.object);
  },
});

// =============================================================================
// Entries Procedure
// =============================================================================

interface EntriesInput {
  object: Record<string, unknown>;
}

const EntriesInputSchema = lazySchema(() => z.object({
  object: z.record(z.string(), z.unknown()).describe("The object"),
}));

type EntriesOutput = Array<[string, unknown]>;

type EntriesProcedure = Procedure<EntriesInput, EntriesOutput, { description: string; tags: string[] }>;

const entriesProcedure: EntriesProcedure = defineProcedure({
  path: ["entries"],
  input: EntriesInputSchema,
  output: lazySchema(() => z.array(z.tuple([z.string(), z.unknown()])).describe("The [key, value] pairs of the object")),
  metadata: {
    description: "Get array of [key, value] pairs",
    tags: ["core", "object"],
  },
  handler: async (input: EntriesInput): Promise<EntriesOutput> => {
    return Object.entries(input.object);
  },
});

// =============================================================================
// FromEntries Procedure
// =============================================================================

interface FromEntriesInput {
  entries: Array<[string, unknown]>;
}

const FromEntriesInputSchema = lazySchema(() => z.object({
  entries: z.array(z.tuple([z.string(), z.unknown()])).describe("The [key, value] pairs"),
}));

type FromEntriesProcedure = Procedure<FromEntriesInput, Record<string, unknown>, { description: string; tags: string[] }>;

const fromEntriesProcedure: FromEntriesProcedure = defineProcedure({
  path: ["fromEntries"],
  input: FromEntriesInputSchema,
  output: recordOutput("The object of the pairs"),
  metadata: {
    description: "Create object from [key, value] pairs",
    tags: ["core", "object"],
  },
  handler: async (input: FromEntriesInput): Promise<Record<string, unknown>> => {
    return Object.fromEntries(input.entries);
  },
});

// =============================================================================
// Pick Procedure
// =============================================================================

interface PickInput {
  object: Record<string, unknown>;
  keys: string[];
}

const PickInputSchema = lazySchema(() => z.object({
  object: z.record(z.string(), z.unknown()).describe("The object"),
  keys: z.array(z.string()).describe("The keys"),
}));

type PickProcedure = Procedure<PickInput, Record<string, unknown>, { description: string; tags: string[] }>;

const pickProcedure: PickProcedure = defineProcedure({
  path: ["pick"],
  input: PickInputSchema,
  output: recordOutput("The object with only the given keys"),
  metadata: {
    description: "Pick specified keys from object",
    tags: ["core", "object"],
  },
  handler: async (input: PickInput): Promise<Record<string, unknown>> => {
    const result: Record<string, unknown> = {};
    for (const key of input.keys) {
      // Only own fields: before, "toString" picked a function of the prototype
      if (hasOwn(input.object, key)) {
        put(result, key, input.object[key]);
      }
    }
    return result;
  },
});

// =============================================================================
// Omit Procedure
// =============================================================================

interface OmitInput {
  object: Record<string, unknown>;
  keys: string[];
}

const OmitInputSchema = lazySchema(() => z.object({
  object: z.record(z.string(), z.unknown()).describe("The object"),
  keys: z.array(z.string()).describe("The keys"),
}));

type OmitProcedure = Procedure<OmitInput, Record<string, unknown>, { description: string; tags: string[] }>;

const omitProcedure: OmitProcedure = defineProcedure({
  path: ["omit"],
  input: OmitInputSchema,
  output: recordOutput("The object without the given keys"),
  metadata: {
    description: "Omit specified keys from object",
    tags: ["core", "object"],
  },
  handler: async (input: OmitInput): Promise<Record<string, unknown>> => {
    const keysToOmit = new Set(input.keys);
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(input.object)) {
      if (!keysToOmit.has(key)) {
        put(result, key, input.object[key]);
      }
    }
    return result;
  },
});

// =============================================================================
// Has Procedure
// =============================================================================

interface HasInput {
  object: Record<string, unknown>;
  path: string;
}

const HasInputSchema = lazySchema(() => z.object({
  object: z.record(z.string(), z.unknown()).describe("The object"),
  path: z.string().describe("The path of the field, with dots (for example user.name)"),
}));

type HasProcedure = Procedure<HasInput, boolean, { description: string; tags: string[] }>;

const hasProcedure: HasProcedure = defineProcedure({
  path: ["has"],
  input: HasInputSchema,
  output: booleanOutput("True when the path exists"),
  metadata: {
    description: "Check if object has a value at the specified path",
    tags: ["core", "object"],
  },
  handler: async (input: HasInput): Promise<boolean> => {
    return getByPath(input.object, input.path) !== undefined;
  },
});

// =============================================================================
// Export Object Procedures
// =============================================================================

/**
 * All object procedures (before namespacing).
 */
const objectProceduresRaw: AnyProcedure[] = [
  getProcedure as AnyProcedure,
  setProcedure as AnyProcedure,
  mergeProcedure as AnyProcedure,
  keysProcedure as AnyProcedure,
  valuesProcedure as AnyProcedure,
  entriesProcedure as AnyProcedure,
  fromEntriesProcedure as AnyProcedure,
  pickProcedure as AnyProcedure,
  omitProcedure as AnyProcedure,
  hasProcedure as AnyProcedure,
];

/**
 * All object procedures namespaced under "client".
 */
// Each one calculates its output from its input: no reads, no changes (CAPABILITIES-2026-10)
export const objectProcedures: AnyProcedure[] = namespace(["client"], withEffects(PURE_EFFECTS, objectProceduresRaw));

/**
 * Object procedures module for registration.
 */
export const objectModule: { name: string; procedures: AnyProcedure[] } = {
  name: "client-object",
  procedures: objectProcedures,
};

// Re-export individual procedures for direct access
export {
  getProcedure,
  setProcedure,
  mergeProcedure,
  keysProcedure,
  valuesProcedure,
  entriesProcedure,
  fromEntriesProcedure,
  pickProcedure,
  omitProcedure,
  hasProcedure,
};
