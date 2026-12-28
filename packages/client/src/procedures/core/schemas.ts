/**
 * Common Schemas
 *
 * Shared schema definitions for procedures that accept any input/output, and the adapter of
 * zod schemas. Every schema here is a Standard Schema v1 (`~standard`), so the core validates
 * them all through `validateSchema()`.
 */

import type { ZodLike, ZodErrorLike } from "../../client/validation/types.js";
import { builtSchema, isLazySchema, lazySchema } from "../lazy-schema.js";
import { isStandardSchema, type JsonSchema, type StandardSchemaV1 } from "../schema.js";

// =============================================================================
// Types (re-export for convenience)
// =============================================================================

export type { ZodLike, ZodErrorLike };

/**
 * A `ZodLike` schema with the `_output` phantom field, for type inference. A zod 4 schema is one.
 */
export interface ZodLikeSchema<T> extends ZodLike<T> {
  _output: T;
}

/** The Standard Schema properties of a schema that accepts every value unchanged. */
function passThrough<T>(): StandardSchemaV1.Props<unknown, T> {
  return {
    version: 1,
    vendor: "@procedures/client",
    validate: (value: unknown) => ({ value: value as T }),
  };
}

// =============================================================================
// Any Schema - Pass-through validation
// =============================================================================

/**
 * A schema that accepts any value and passes it through. Its JSON Schema is `{}` (any value).
 * Used for procedures with dynamic or unknown input/output types.
 */
export const anySchema: ZodLike<any> & StandardSchemaV1<unknown, any> & { readonly "~jsonSchema": JsonSchema } = {
  parse: (value: unknown) => value,
  safeParse: (value: unknown) => ({ success: true, data: value }),
  "~standard": passThrough<any>(),
  "~jsonSchema": {},
};

/**
 * This function gives a pass-through schema for the type `T`: it validates nothing and has no JSON
 * Schema. The type parameter only gives the TypeScript type.
 *
 * Use it for internal procedures where a real schema adds nothing. Give a real schema (zod) to a
 * procedure that an MCP server or the CLI exposes. Then the host validates its input, and its
 * tools and help describe the fields (roadmap 2.1).
 *
 * ```ts
 * createProcedure().path(["a", "b"]).input(typed<{ id: string }>()).output(typed<number>())
 * ```
 */
export function typed<T>(): ZodLikeSchema<T> & StandardSchemaV1<unknown, T> {
  return {
    parse: (data: unknown) => data as T,
    safeParse: (data: unknown) => ({ success: true as const, data: data as T }),
    _output: undefined as unknown as T,
    "~standard": passThrough<T>(),
  };
}

/**
 * This function gives a pass-through schema for the type `T`.
 *
 * @deprecated Use `typed<T>()`. A later MINOR removes `typedAnySchema` (tracker item O58, decision D13).
 */
export function typedAnySchema<T>(): ZodLike<T> & StandardSchemaV1<unknown, T> {
  return {
    parse: (value: unknown) => value as T,
    safeParse: (value: unknown) => ({ success: true, data: value as T }),
    "~standard": passThrough<T>(),
  };
}

// =============================================================================
// Zod Adapter - Wraps a Zod schema for the procedure system
// =============================================================================

/**
 * This function gives a zod schema the type of a procedure schema (`ZodLikeSchema<T>`). A zod 4
 * schema is a Standard Schema already, so the function returns it unchanged: the validation and
 * the JSON Schema come from zod itself.
 *
 * A lazy schema (`lazySchema`) stays lazy: its first use builds it.
 *
 * An object with only a `parse` method gets `safeParse` and `~standard` around that method.
 *
 * @deprecated Give the zod schema to `input()` and `output()` directly: they take each Standard
 * Schema and infer its type. To check a schema against a type, write `const s: z.ZodType<T> = ...`.
 * For a parse-only object, write a Standard Schema (`~standard`). A later MINOR removes
 * `zodAdapter` (tracker item O58, decision D13).
 */
export function zodAdapter<T>(schema: { parse: (data: unknown) => T }): ZodLikeSchema<T> {
  // The check of the kind reads the schema, and each read of a lazy schema builds it
  if (isLazySchema(schema)) return lazySchema(() => zodAdapter<T>(builtSchema(schema)));
  if (isStandardSchema(schema) && typeof (schema as { safeParse?: unknown }).safeParse === "function") {
    return schema as unknown as ZodLikeSchema<T>;
  }
  const safeParse = (data: unknown): { success: true; data: T } | { success: false; error: ZodErrorLike } => {
    try {
      return { success: true, data: schema.parse(data) };
    } catch (error) {
      const err = error as { message?: string; issues?: ZodErrorLike["issues"]; errors?: ZodErrorLike["errors"] };
      const message = err.message ?? "Validation failed";
      // A plain Error has no issues: its message is the one issue
      const issues = err.issues ?? err.errors;
      return { success: false, error: { message, issues: issues && issues.length > 0 ? issues : [{ message }] } };
    }
  };
  return {
    parse: (data: unknown) => schema.parse(data),
    safeParse,
    _output: undefined as unknown as T,
    "~standard": {
      version: 1,
      vendor: "@procedures/client",
      validate: (value: unknown) => {
        const result = safeParse(value);
        return result.success
          ? { value: result.data }
          : { issues: (result.error.issues ?? []).map((issue) => ({ message: issue.message, path: issue.path })) };
      },
    },
  } as ZodLikeSchema<T>;
}

// =============================================================================
// Output Schema - Pass-through schema for output types
// =============================================================================

/**
 * This function gives a pass-through schema for the type `T`.
 *
 * @deprecated Use `typed<T>()`. A later MINOR removes `outputSchema` (tracker item O58, decision D13).
 */
export function outputSchema<T>(): ZodLikeSchema<T> & StandardSchemaV1<unknown, T> {
  return typed<T>();
}
