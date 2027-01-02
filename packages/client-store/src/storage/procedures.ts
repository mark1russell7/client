/**
 * procedure.register: register a procedure at run time, from a handler reference.
 *
 * With `persist`, the procedure goes into the store of a synced registry (`createSyncedRegistry()`),
 * and only with a handler that the store's loader allows: never a stub (deep dive CORE-16). Without
 * a store, `persist` fails with the code NOT_CONFIGURED.
 *
 * The programs of `procedure.define` have their own store: `procedure.store`, `load` and `sync`
 * (../program-store/procedures.ts, roadmap 3.2).
 */

import * as z from "zod";
import { defineProcedure, pathToKey, typed } from "@procedures/client";
import type { AnyProcedure, ProcedureContext, ProcedurePath } from "@procedures/client";
import { callerRegistry } from "../program-store/attach.js";
import type { HandlerReference, SerializedProcedure } from "./types.js";
import { deserializeProcedure, deserializeProcedureSync } from "./serialization.js";
import { getProcedureStore, type SyncedProcedureRegistry } from "./synced-registry.js";
import { ProcedureStoreError } from "../errors.js";

// =============================================================================
// The store of the caller
// =============================================================================

export { ProcedureStoreError } from "../errors.js";

/** The store of the caller's registry, or a NOT_CONFIGURED error. */
function requireStore(ctx: ProcedureContext | undefined, what: string): SyncedProcedureRegistry {
  const store = getProcedureStore(callerRegistry(ctx));
  if (!store) {
    throw new ProcedureStoreError(
      "NOT_CONFIGURED",
      `${what} needs a procedure store, and this registry has none. ` +
        "Wrap the registry with createSyncedRegistry() or new SyncedProcedureRegistry()."
    );
  }
  return store;
}

// =============================================================================
// procedure.register - Register procedure at runtime
// =============================================================================

interface RegisterInput {
  /** Procedure path */
  path: ProcedurePath;
  /** Procedure metadata */
  metadata?: Record<string, unknown> | undefined;
  /** Whether procedure supports streaming */
  streaming?: boolean | undefined;
  /** Handler reference for loading */
  handlerRef?: HandlerReference | undefined;
  /** Whether to persist to storage */
  persist?: boolean | undefined;
}

interface RegisterOutput {
  success: boolean;
  message: string;
  path: ProcedurePath;
  /** False for a declaration: the procedure has no handler, and a Client sends its calls to the transport */
  hasHandler: boolean;
}

/** The names of the metadata that the guards of a host read. Only the code of a handler can know them. */
const GUARDS: readonly string[] = ["effects", "calls", "fsRoot"];

/**
 * The metadata without the fields that the guards of a host read. The module of a handler gives no effects, so a claim
 * of the caller is not verified. Without the claim, the effects are not declared, and a capability refuses the call.
 */
function withoutClaims(metadata: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(metadata).filter(([name]) => !GUARDS.includes(name)));
}

export const procedureRegisterProcedure: AnyProcedure = defineProcedure({
  path: ["procedure", "register"],
  input: z.object({
    path: z.array(z.string().min(1)).min(1).describe("The path of the procedure: a list of segments"),
    metadata: z
      .record(z.string(), z.unknown())
      .optional()
      .describe("The metadata of the procedure. With a handler, its effects, calls and fsRoot are ignored: nothing verifies them"),
    streaming: z.boolean().optional().describe("True for a procedure that streams"),
    handlerRef: z
      .object({ module: z.string().min(1), export: z.string().min(1) })
      .optional()
      .describe("The module and the export of the handler. The handler loader of the synced registry must allow the module"),
    persist: z.boolean().optional().describe("True to write the record to the store of the synced registry"),
  }),
  output: typed<RegisterOutput>(),
  metadata: {
    description: "Register a procedure at runtime. It never replaces a procedure",
    tags: ["procedure", "registry", "storage"],
    // It never replaces a registered procedure. With `persist`, it writes the record to the
    // store of the synced registry, over a stored record of the same key.
    effects: { reads: ["registry"], writes: ["registry"] },
    // The handler is a function of any allowed module, so no root of the files can examine its paths
    fsRoot: { refuse: "it adds a handler that the root cannot confine" },
  },
  handler: async (input: RegisterInput, ctx: ProcedureContext): Promise<RegisterOutput> => {
    const { path, metadata = {}, streaming, handlerRef, persist = false } = input;
    const key = pathToKey(path);
    const registry = callerRegistry(ctx);
    const store = persist ? requireStore(ctx, "procedure.register with persist") : getProcedureStore(registry);
    // The same answer for each branch, and no import of a handler that nothing uses
    if (registry.get(path)) {
      return { success: false, message: `Procedure already registered at path: ${key}`, path, hasHandler: false };
    }
    const loader = store?.getHandlerLoader();
    const serialized: SerializedProcedure = {
      path,
      metadata: handlerRef && loader ? withoutClaims(metadata) : metadata,
      streaming,
      handlerRef,
      storedAt: Date.now(),
    };

    if (persist && store) {
      // A stored procedure needs a handler: never store a stub (deep dive CORE-16)
      const procedure = handlerRef && loader ? await deserializeProcedure(serialized, { handlerLoader: loader }) : undefined;
      if (!procedure?.handler) {
        throw new ProcedureStoreError(
          "NO_HANDLER",
          `procedure.register with persist needs a handler for ${key}: give a handlerRef ` +
            "that the handler loader of the store allows."
        );
      }
      store.register(procedure, { override: false, handlerRef });
      await store.flushWrites();
      return { success: true, message: `Registered and stored ${key}`, path, hasHandler: true };
    }

    // No persist: load the handler when the store's loader allows it, else declare a stub
    const procedure =
      handlerRef && loader ? await deserializeProcedure(serialized, { handlerLoader: loader }) : deserializeProcedureSync(serialized);
    try {
      registry.register(procedure, { override: false });
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : "Registration failed",
        path,
        hasHandler: false,
      };
    }

    const hasHandler = typeof procedure.handler === "function";
    return {
      success: true,
      message: hasHandler
        ? `Registered ${key}`
        : `Registered ${key} with no handler: a Client sends the calls of this path to its transport` +
          (handlerRef ? `. The handlerRef ${handlerRef.module}#${handlerRef.export} ${loader ? "gave no handler" : "is not used, because this registry has no handler loader"}` : ""),
      path,
      hasHandler,
    };
  },
});
