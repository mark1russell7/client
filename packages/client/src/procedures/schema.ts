/**
 * The schemas of procedures: Standard Schema v1, validation and JSON Schema.
 *
 * A procedure's input and output schema is a Standard Schema (https://standardschema.dev):
 * zod 4, valibot, arktype and other libraries give one. An older schema with only `parse` and
 * `safeParse` (`ZodLike`) also works. Every part of the ecosystem validates and describes a
 * schema through the two functions of this module:
 *
 * - `validateSchema()` validates a value (sync when the schema is sync, so a handler can start
 *   before the first `await`).
 * - `jsonSchemaOf()` gives the JSON Schema of the input or the output, for the MCP tools, the
 *   help and the flags of `mark`, its manifest and the site's catalog.
 *
 * Before, each tool read the private fields of zod 3 (`_def`), the MCP server converted
 * schemas with a zod 3 library, and most procedures had a schema that validated nothing.
 */

import { toJSONSchema } from "zod";
import type { ZodLike } from "../client/validation/types.js";
import { builtSchema } from "./lazy-schema.js";

// =============================================================================
// Standard Schema v1 (the interface of the specification, copied as it advises)
// =============================================================================

/** A schema of the Standard Schema specification, version 1. */
export interface StandardSchemaV1<Input = unknown, Output = Input> {
  /** The properties of the specification. */
  readonly "~standard": StandardSchemaV1.Props<Input, Output>;
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export declare namespace StandardSchemaV1 {
  /** The properties of a Standard Schema. */
  export interface Props<Input = unknown, Output = Input> {
    /** The version number of the specification. */
    readonly version: 1;
    /** The name of the library that made the schema. */
    readonly vendor: string;
    /** The function that validates a value. */
    readonly validate: (value: unknown) => Result<Output> | Promise<Result<Output>>;
    /** The input and output types of the schema (types only). */
    readonly types?: Types<Input, Output> | undefined;
  }

  /** The result of a validation. */
  export type Result<Output> = SuccessResult<Output> | FailureResult;

  /** A valid value. */
  export interface SuccessResult<Output> {
    readonly value: Output;
    readonly issues?: undefined;
  }

  /** An invalid value. */
  export interface FailureResult {
    readonly issues: ReadonlyArray<Issue>;
  }

  /** One problem of an invalid value. */
  export interface Issue {
    readonly message: string;
    readonly path?: ReadonlyArray<PropertyKey | PathSegment> | undefined;
  }

  /** A part of the path of an issue. */
  export interface PathSegment {
    readonly key: PropertyKey;
  }

  /** The input and output types of a schema. */
  export interface Types<Input = unknown, Output = Input> {
    readonly input: Input;
    readonly output: Output;
  }

  /** The input type of a Standard Schema. */
  export type InferInput<Schema extends StandardSchemaV1> = NonNullable<Schema["~standard"]["types"]>["input"];

  /** The output type of a Standard Schema. */
  export type InferOutput<Schema extends StandardSchemaV1> = NonNullable<Schema["~standard"]["types"]>["output"];
}

/**
 * The JSON Schema converter of a schema (the "Standard JSON Schema" property that zod 4 gives in
 * `~standard.jsonSchema`).
 */
export interface StandardJSONSchemaConverter {
  input(options: { target: JsonSchemaTarget }): Record<string, unknown>;
  output(options: { target: JsonSchemaTarget }): Record<string, unknown>;
}

/** The JSON Schema dialects that a converter can give. */
export type JsonSchemaTarget = "draft-2020-12" | "draft-07" | "openapi-3.0";

// =============================================================================
// The schema of a procedure
// =============================================================================

/**
 * The input or output schema of a procedure: a Standard Schema, or an older schema with
 * `parse`/`safeParse` (`ZodLike`).
 */
export type ProcedureSchema<T = unknown> = StandardSchemaV1<unknown, T> | ZodLike<T>;

/** The type that a schema gives. */
export type InferSchema<S> =
  S extends StandardSchemaV1<unknown, infer T> ? T : S extends ZodLike<infer U> ? U : unknown;

/** True for a value that has the properties of a Standard Schema v1. */
export function isStandardSchema(value: unknown): value is StandardSchemaV1 {
  if (value === null || (typeof value !== "object" && typeof value !== "function")) return false;
  const props = (value as { "~standard"?: { version?: unknown; validate?: unknown } })["~standard"];
  return !!props && props.version === 1 && typeof props.validate === "function";
}

// =============================================================================
// Validation
// =============================================================================

/** The result of `validateSchema()`. */
export type SchemaResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message: string; readonly issues: ReadonlyArray<StandardSchemaV1.Issue> };

/** The text of an issue path: `filter.status` or `items[2]`. */
function pathText(path: StandardSchemaV1.Issue["path"]): string {
  let text = "";
  for (const part of path ?? []) {
    const key = typeof part === "object" && part !== null ? (part as StandardSchemaV1.PathSegment).key : part;
    text += typeof key === "number" ? `[${key}]` : text === "" ? String(key) : `.${String(key)}`;
  }
  return text;
}

/**
 * The issues inside an issue. Zod gives them for a record key and a map or set element
 * (`issues`), and for each branch of a union (`errors`). Their messages are often the useful
 * part: "Invalid key in record" alone hides the message of the key schema.
 */
function innerIssues(issue: StandardSchemaV1.Issue): StandardSchemaV1.Issue[] {
  const nested = issue as { issues?: unknown; errors?: unknown };
  if (Array.isArray(nested.issues)) return nested.issues as StandardSchemaV1.Issue[];
  if (Array.isArray(nested.errors)) {
    return (nested.errors as unknown[]).flatMap((branch) => (Array.isArray(branch) ? branch : [branch])) as StandardSchemaV1.Issue[];
  }
  return [];
}

/** The text of an issue and of the issues inside it, to a depth of three. */
function issueText(issue: StandardSchemaV1.Issue, depth: number): string {
  const own = issue.path?.length ? `${pathText(issue.path)}: ${issue.message}` : issue.message;
  if (depth >= 3) return own;
  const inner = [...new Set(innerIssues(issue).map((nested) => issueText(nested, depth + 1)))];
  return inner.length > 0 ? `${own} (${inner.join("; ")})` : own;
}

/**
 * One line for each issue: `filter: Expected object, received string`. The issues inside an
 * issue follow it in parentheses: `portions.cups: Invalid key in record (write cup, not cups)`.
 */
export function describeIssues(issues: ReadonlyArray<StandardSchemaV1.Issue>): string {
  return issues.map((issue) => issueText(issue, 0)).join("; ");
}

function fromStandard<T>(result: StandardSchemaV1.Result<T>): SchemaResult<T> {
  if (result.issues) {
    return { ok: false, message: describeIssues(result.issues) || "Validation failed", issues: result.issues };
  }
  return { ok: true, value: (result as StandardSchemaV1.SuccessResult<T>).value };
}

/**
 * This function validates a value against a schema. It returns a result, not a Promise, when
 * the schema validates synchronously, so a caller can start the handler before an `await`.
 */
export function validateSchema<T>(given: ProcedureSchema<T>, value: unknown): SchemaResult<T> | Promise<SchemaResult<T>> {
  const schema = builtSchema(given);
  if (isStandardSchema(schema)) {
    const result = (schema as StandardSchemaV1<unknown, T>)["~standard"].validate(value);
    return result instanceof Promise ? result.then(fromStandard) : fromStandard(result);
  }
  const legacy = schema as ZodLike<T>;
  const parsed = legacy.safeParse(value);
  if (parsed.success) return { ok: true, value: parsed.data };
  const error = parsed.error as { message?: string; issues?: StandardSchemaV1.Issue[]; errors?: StandardSchemaV1.Issue[] };
  const issues = error.issues ?? error.errors ?? [{ message: error.message ?? "Validation failed" }];
  return { ok: false, message: error.message ?? describeIssues(issues), issues };
}

/** This function validates a value and waits for an asynchronous schema. */
export async function validateSchemaAsync<T>(schema: ProcedureSchema<T>, value: unknown): Promise<SchemaResult<T>> {
  return validateSchema(schema, value);
}

// =============================================================================
// JSON Schema
// =============================================================================

/** A JSON Schema object. */
export type JsonSchema = Record<string, unknown>;

/**
 * A schema that describes itself: a pass-through schema can give a JSON Schema this way (for
 * example `{}`, any value). A Standard Schema with a converter does not need it.
 */
export interface JsonSchemaSource {
  readonly "~jsonSchema"?: JsonSchema | undefined;
}

/**
 * The JSON Schema of the input (`io: "input"`, the default) or the output of a schema, or
 * `undefined` when the schema cannot describe itself (a custom schema with only `parse`).
 *
 * The default dialect is draft-07, which every MCP client reads. A zod type that JSON cannot
 * show (a date, a transform) becomes `{}`, so a description never fails.
 */
export function jsonSchemaOf(
  given: ProcedureSchema | undefined,
  options: { io?: "input" | "output"; target?: JsonSchemaTarget } = {}
): JsonSchema | undefined {
  if (!given) return undefined;
  // The metadata of zod belong to the built schema, not to its lazy form
  const schema = builtSchema(given);
  const io = options.io ?? "input";
  const target = options.target ?? "draft-07";
  const own = (schema as JsonSchemaSource)["~jsonSchema"];
  if (own) return own;
  // A zod 4 schema: z.toJSONSchema can replace the types that JSON cannot show
  if ((schema as { _zod?: unknown })._zod !== undefined) {
    try {
      return withoutDialect(toJSONSchema(schema as never, { io, target, unrepresentable: "any" }) as JsonSchema);
    } catch {
      return undefined;
    }
  }
  // Another library: its Standard JSON Schema converter
  const converter = (schema as { "~standard"?: { jsonSchema?: StandardJSONSchemaConverter } })["~standard"]?.jsonSchema;
  if (converter && typeof converter[io] === "function") {
    try {
      return withoutDialect(converter[io]({ target }));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** The `$schema` key names the dialect: a tool list and a manifest do not need it on each schema. */
function withoutDialect(schema: JsonSchema): JsonSchema {
  if (!("$schema" in schema)) return schema;
  const { $schema: _dialect, ...rest } = schema;
  return rest;
}

// =============================================================================
// Workspace inputs
// =============================================================================

/**
 * The JSON Schema keyword of an input that names a workspace. Its value is the access of the call
 * to that workspace. A workflow check reads it from the manifest, and compares it with the grants.
 */
export const WORKSPACE_KEYWORD = "x-workspace";

/** The access of a call to the workspace that an input names. */
export type WorkspaceAccess = "read" | "write";

/**
 * This function marks a zod 4 input schema as the name of a workspace. The JSON Schema of the
 * input then has the keyword `x-workspace` with the access, and so has the manifest.
 *
 * The mark is metadata of this schema instance. A zod method after it makes a new instance, so
 * call this function last: `workspaceInput(z.string().min(1).describe("The workspace"), "read")`.
 *
 * @param schema - A zod 4 schema of one input field.
 * @param access - `read` when the call reads the workspace, `write` when it changes it.
 * @returns The schema with the mark. The other metadata, for example the description, stays.
 * @throws TypeError when the schema is not a zod 4 schema, or the access is not `read` or `write`.
 */
export function workspaceInput<S extends ProcedureSchema>(schema: S, access: WorkspaceAccess): S {
  const zod = schema as { _zod?: unknown; meta?: unknown };
  if (zod._zod === undefined || typeof zod.meta !== "function") throw new TypeError("workspaceInput needs a zod 4 schema.");
  if (access !== "read" && access !== "write") throw new TypeError(`The access of a workspace input is read or write, not ${String(access)}.`);
  const meta = zod.meta as (this: unknown, data?: Record<string, unknown>) => unknown;
  const own = meta.call(schema) as Record<string, unknown> | undefined;
  return meta.call(schema, { ...own, [WORKSPACE_KEYWORD]: access }) as S;
}
