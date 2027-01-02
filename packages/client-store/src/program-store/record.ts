/**
 * The record of a program, from its path and its program. This code is not in `types.ts`, because the
 * entry `@procedures/store/indexeddb` loads that file, and it must not load the codec of the paths.
 */

import type { AggregationDefinition, ProcedurePath } from "@procedures/client";
import { pathToKey } from "@procedures/client/browser";
import { checkStoredProgram, type StoredProgram } from "./types.js";

/** The fields of a stored program that its path and its program do not give. */
export interface StoredProgramFacts {
  /** The metadata of the procedure, without the program. */
  readonly metadata?: Record<string, unknown> | undefined;
  /** The name of the program, for a list of programs. */
  readonly name?: string | undefined;
  /** The description of the program, in words. */
  readonly description?: string | undefined;
  /**
   * The time of the record, in milliseconds since 1970.
   * @default Date.now()
   */
  readonly storedAt?: number | undefined;
}

/**
 * True when a program store can keep a path. The key of a record is its path with dots. So each segment has
 * text, and no segment has a dot or a percent sign.
 */
export function isStorablePath(path: readonly string[]): boolean {
  return path.length > 0 && path.every((segment) => segment !== "" && !/[.%]/.test(segment));
}

/**
 * This function makes the record of a program, for the `put` of a program store. It sets the key from the path and
 * checks the record. It throws `TypeError` for a path or a program that a store cannot keep.
 *
 * @example
 * ```typescript
 * const program: AggregationDefinition = { $proc: ["client", "add"], input: { a: 1, b: 2 } };
 * await store.put(storedProgram(["reports", "weekly"], program, { name: "The weekly report" }));
 * ```
 */
export function storedProgram(path: ProcedurePath, program: AggregationDefinition, facts: StoredProgramFacts = {}): StoredProgram {
  if (!isStorablePath(path)) {
    throw new TypeError(`The path of a stored program needs segments with text, without "." and "%": ${JSON.stringify(path)}`);
  }
  const { metadata, name, description, storedAt = Date.now() } = facts;
  return checkStoredProgram({
    key: pathToKey(path),
    path: [...path],
    program,
    storedAt,
    ...(metadata !== undefined && { metadata }),
    ...(name !== undefined && { name }),
    ...(description !== undefined && { description }),
  });
}
