/**
 * Procedure Serialization
 *
 * Utilities for converting procedures to/from serialized format.
 * Enables storage and transmission of procedure definitions.
 */

import type { AnyProcedure, ProcedurePath } from "@procedures/client";
import { pathToKey } from "@procedures/client";
import type { SerializedProcedure, HandlerReference, HandlerLoader } from "./types.js";

// =============================================================================
// Any Schema (for deserialized procedures without schemas)
// =============================================================================

/**
 * Passthrough schema that accepts any value.
 * Used for deserialized procedures where original schemas aren't available.
 */
const anySchema: {
  parse: (data: unknown) => unknown;
  safeParse: (data: unknown) => { success: true; data: unknown };
  _output: unknown;
} = {
  parse: (data: unknown) => data,
  safeParse: (data: unknown) => ({ success: true as const, data }),
  _output: undefined as unknown,
};

// =============================================================================
// Serialize Procedure
// =============================================================================

/**
 * Options for serializing a procedure.
 */
export interface SerializeOptions {
  /** Handler reference to store (optional, handlers can't be serialized directly) */
  handlerRef?: HandlerReference | undefined;

  /** Whether to include version info */
  includeVersion?: boolean | undefined;
}

/**
 * Serialize a procedure to storable format.
 *
 * Note: Handler functions cannot be serialized. If the procedure has a handler,
 * you should provide a `handlerRef` that can be used to load it later.
 *
 * @param procedure - Procedure to serialize
 * @param options - Serialization options
 * @returns Serialized procedure definition
 *
 * @example
 * ```typescript
 * const serialized = serializeProcedure(myProcedure, {
 *   handlerRef: {
 *     module: "@procedures/cli-run",
 *     export: "libScanHandler",
 *   },
 * });
 * ```
 */
export function serializeProcedure(
  procedure: AnyProcedure,
  options: SerializeOptions = {}
): SerializedProcedure {
  const serialized: SerializedProcedure = {
    path: procedure.path,
    metadata: { ...procedure.metadata },
    storedAt: Date.now(),
  };

  // Only include streaming if explicitly set
  if (procedure.streaming !== undefined) {
    serialized.streaming = procedure.streaming;
  }

  // Include handler reference if provided
  if (options.handlerRef) {
    serialized.handlerRef = options.handlerRef;
  }

  // Include version if requested
  if (options.includeVersion) {
    serialized.version = 1;
  }

  return serialized;
}

// =============================================================================
// Deserialize Procedure
// =============================================================================

/**
 * Options for deserializing a procedure.
 */
export interface DeserializeOptions {
  /** Handler loader to restore handlers from references */
  handlerLoader?: HandlerLoader | undefined;
}

/**
 * Deserialize a procedure from stored format.
 *
 * Returns a stub procedure without a handler unless a handlerLoader is provided
 * and the serialized procedure has a handlerRef.
 *
 * @param data - Serialized procedure data
 * @param options - Deserialization options
 * @returns Procedure (stub if no handler can be loaded)
 *
 * @example
 * ```typescript
 * // Deserialize as stub (no handler)
 * const stub = await deserializeProcedure(data);
 *
 * // Deserialize with handler loading
 * const proc = await deserializeProcedure(data, {
 *   handlerLoader: myLoader,
 * });
 * ```
 */
export async function deserializeProcedure(
  data: SerializedProcedure,
  options: DeserializeOptions = {}
): Promise<AnyProcedure> {
  const procedure: AnyProcedure = {
    path: data.path,
    input: anySchema,
    output: anySchema,
    metadata: { ...data.metadata },
  };

  // Set streaming if present
  if (data.streaming !== undefined) {
    procedure.streaming = data.streaming;
  }

  // Try to load handler if reference exists and loader is provided
  if (data.handlerRef && options.handlerLoader) {
    try {
      const handler = await options.handlerLoader.load(data.handlerRef);
      if (handler && typeof handler === "function") {
        procedure.handler = handler as AnyProcedure["handler"];
      }
    } catch {
      // Handler loading failed, procedure remains a stub
    }
  }

  return procedure;
}

/**
 * Synchronous version that always returns a stub.
 * Use when you don't need to load handlers.
 */
export function deserializeProcedureSync(data: SerializedProcedure): AnyProcedure {
  const procedure: AnyProcedure = {
    path: data.path,
    input: anySchema,
    output: anySchema,
    metadata: { ...data.metadata },
  };

  if (data.streaming !== undefined) {
    procedure.streaming = data.streaming;
  }

  return procedure;
}

// =============================================================================
// Storage Key Utilities
// =============================================================================

/**
 * Get the storage key (ID) for a procedure.
 * Uses the dot-separated path as the key.
 *
 * @param pathOrProcedure - Procedure path or procedure object
 * @returns Storage key string
 */
export function getProcedureKey(pathOrProcedure: ProcedurePath | AnyProcedure): string {
  const path = Array.isArray(pathOrProcedure) ? pathOrProcedure : pathOrProcedure.path;
  return pathToKey(path);
}

/**
 * Get the storage key from a serialized procedure.
 */
export function getSerializedKey(data: SerializedProcedure): string {
  return pathToKey(data.path);
}

// =============================================================================
// Batch Operations
// =============================================================================

/**
 * Serialize multiple procedures.
 *
 * @param procedures - Procedures to serialize
 * @param options - Serialization options
 * @returns Array of [key, serialized] tuples for batch storage
 */
export function serializeProcedures(
  procedures: AnyProcedure[],
  options: SerializeOptions = {}
): Array<[string, SerializedProcedure]> {
  return procedures.map((proc) => [
    getProcedureKey(proc),
    serializeProcedure(proc, options),
  ]);
}

/**
 * Deserialize multiple procedures.
 *
 * @param items - Array of serialized procedures
 * @param options - Deserialization options
 * @returns Array of procedures
 */
export async function deserializeProcedures(
  items: SerializedProcedure[],
  options: DeserializeOptions = {}
): Promise<AnyProcedure[]> {
  return Promise.all(items.map((item) => deserializeProcedure(item, options)));
}

// =============================================================================
// Default Handler Loader
// =============================================================================

/**
 * This function tells if a module name stays inside the package that its first segments name. A
 * package without an `exports` field resolves the rest of the name as a URL against its folder.
 * Thus a `..` segment leaves the package. `%2e`, a backslash and a tab inside the segment give the
 * same segment in a URL, so they are refused too.
 */
function staysInPackage(specifier: string): boolean {
  // eslint-disable-next-line no-control-regex -- a URL parser drops a tab and a line end
  if (/[\\%\u0000-\u001f]/.test(specifier)) return false;
  return specifier.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

/**
 * Create a handler loader using dynamic imports of the allowed modules only.
 *
 * A stored procedure record names the module of its handler, and the storage can be remote
 * (`api`, `hybrid`). So the loader imports only the modules in `allowedModules` (exact package
 * names, or a prefix that ends with "*"), and never a URL or a path (`data:`, `file:`, `node:`,
 * `./x`, `/x`, a drive letter). A name under a prefix that can leave its package is refused too
 * (`express/../../x.mjs`). Before, it imported any module that a record named: a record
 * with `node:child_process` ran a shell command (BUGS-2026-07 M11, deep dive CORE-7, DATA-11).
 *
 * @param allowedModules - Module names the loader may import, such as "@procedures/git"
 * @returns Handler loader that uses import() to load allowed modules
 *
 * @example
 * ```typescript
 * const loader = createDynamicHandlerLoader(["@procedures/*"]);
 * const handler = await loader.load({
 *   module: "@procedures/cli-run",
 *   export: "libScanHandler",
 * });
 * ```
 */
export function createDynamicHandlerLoader(allowedModules: readonly string[]): HandlerLoader {
  const allowed = (specifier: string): boolean => {
    // A URL scheme (data:, file:, node:, C:) or a relative or absolute path is never allowed
    if (/^[a-z][a-z0-9+.-]*:/i.test(specifier) || /^[./\\]/.test(specifier)) {
      return false;
    }
    return allowedModules.some((entry) =>
      entry.endsWith("*") ? staysInPackage(specifier) && specifier.startsWith(entry.slice(0, -1)) : specifier === entry
    );
  };
  return {
    async load(ref: HandlerReference): Promise<unknown | undefined> {
      if (!allowed(ref.module)) {
        return undefined;
      }
      try {
        // The specifier is checked against the allowlist above. A bundler cannot follow it.
        const module = await import(/* @vite-ignore */ ref.module);
        return module[ref.export];
      } catch {
        return undefined;
      }
    },
  };
}
