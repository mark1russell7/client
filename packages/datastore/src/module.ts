/**
 * The procedures of @procedures/datastore as data. An import of this file registers nothing.
 *
 * - `datastore.catalog.check` gives the problems of a catalog. The logic is the function `checkCatalog` of the entry
 *   `@procedures/datastore/catalog`. The procedure is pure: it reads no store.
 * - `datastore.capabilities` gives the capability list of one store of the host. It reads no row.
 *
 * Each host gives its stores to `createDatastoreModule`. The default module has no store.
 */

import { createProcedure, defineModule, pathToKey, registerModules, PROCEDURE_REGISTRY, PURE_EFFECTS, type AnyProcedure, type Effects, type ProcedureContext, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { checkCatalog } from "./catalog/check.js";
import { DATASTORE_ATTRIBUTES, observed } from "./telemetry.js";
import type { Datastore } from "./contract/datastore.js";
import { CapabilitiesInputSchema, CapabilitiesOutputSchema, CatalogCheckInputSchema, CatalogCheckOutputSchema, type CapabilitiesInput, type CapabilitiesOutput, type CatalogCheckInput } from "./types.js";

/** The name of the module. */
export const DATASTORE_MODULE_NAME = "@procedures/datastore";

/** The path of `datastore.catalog.check`. */
const CHECK_PATH = ["datastore", "catalog", "check"];

const catalogCheckProcedure: AnyProcedure = createProcedure()
  .path(CHECK_PATH)
  .input(CatalogCheckInputSchema)
  .output(CatalogCheckOutputSchema)
  .meta({
    description: "Check the catalog of a datastore: its ids, names, links, delete rules, views and formulas. Each problem has its rule, its record and its path",
    tags: ["datastore", "catalog", "check"],
    args: ["catalog"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async ({ catalog }: CatalogCheckInput) =>
    observed(
      pathToKey(CHECK_PATH),
      () => checkCatalog(catalog),
      ({ ok, problems }) => ({
        outcome: ok ? "ok" : "problems",
        spanAttributes: { [DATASTORE_ATTRIBUTES.problems]: problems.length, [DATASTORE_ATTRIBUTES.rules]: [...new Set(problems.map(({ rule }) => rule))] },
      }),
    ),
  )
  .build();

/** The path of `datastore.capabilities`. */
const CAPABILITIES_PATH = ["datastore", "capabilities"];

/** The effects of a procedure that reads only the settings of the host. */
const HOST_READ: Effects = { reads: [], writes: [], idempotent: true, destructive: false };

/** An open store, as the procedures use it. */
export type HostStore = Pick<Datastore, "system" | "capabilities">;

/** The settings of a host. */
export interface DatastoreHostOptions {
  /**
   * This function gives an open store by its id, for the caller of the context. It gives `undefined` for an id with no
   * store, and for a store that the caller cannot see. The two cases have one answer, so a caller does not learn which
   * stores there are.
   */
  readonly storeOf?: (id: string, context: ProcedureContext) => HostStore | undefined | Promise<HostStore | undefined>;
}

/** This function makes the procedure `datastore.capabilities` for the stores of a host. */
const capabilitiesProcedure = ({ storeOf }: DatastoreHostOptions): AnyProcedure =>
  createProcedure()
    .path(CAPABILITIES_PATH)
    .input(CapabilitiesInputSchema)
    .output(CapabilitiesOutputSchema)
    .meta({
      description: "Give the capability list of a store: for each capability, who does the work (the store, the core or no program), how, and the evidence",
      tags: ["datastore", "store", "capabilities"],
      args: ["store"],
      shorts: {},
      output: "json",
      effects: HOST_READ,
    })
    .handler(async ({ store: id }: CapabilitiesInput, context: ProcedureContext) =>
      observed(
        pathToKey(CAPABILITIES_PATH),
        async (): Promise<CapabilitiesOutput> => {
          const store = await storeOf?.(id, context);
          return store === undefined ? { ok: false, code: "NOT_FOUND" } : { ok: true, system: store.system, capabilities: store.capabilities };
        },
        (answer) => (answer.ok ? { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.system]: answer.system } } : { outcome: "problems" }),
      ),
    )
    .build();

/** This function makes the module with the procedures `datastore.*` for the stores of a host. */
export function createDatastoreModule(options: DatastoreHostOptions = {}): ProcedureModule {
  return defineModule(DATASTORE_MODULE_NAME, [catalogCheckProcedure, capabilitiesProcedure(options)]);
}

/** The module with the procedures `datastore.*` and no store. */
export const datastoreModule: ProcedureModule = /* @__PURE__ */ createDatastoreModule();

export default datastoreModule;

/**
 * This function registers the procedures of @procedures/datastore in a registry. The default is the
 * global registry.
 */
export function registerDatastoreProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [datastoreModule]);
}
