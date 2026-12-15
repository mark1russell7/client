/**
 * The procedures of @procedures/datastore as data. An import of this file registers nothing.
 *
 * `datastore.catalog.check` gives the problems of a catalog. The logic is the function `checkCatalog` of the entry
 * `@procedures/datastore/catalog`. The procedure is pure: it reads no store.
 */

import { createProcedure, defineModule, pathToKey, registerModules, PROCEDURE_REGISTRY, PURE_EFFECTS, type AnyProcedure, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { checkCatalog } from "./catalog/check.js";
import { DATASTORE_ATTRIBUTES, observed } from "./telemetry.js";
import { CatalogCheckInputSchema, CatalogCheckOutputSchema, type CatalogCheckInput } from "./types.js";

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

/** The module with the procedures `datastore.*`. */
export const datastoreModule: ProcedureModule = defineModule(DATASTORE_MODULE_NAME, [catalogCheckProcedure]);

export default datastoreModule;

/**
 * This function registers the procedures of @procedures/datastore in a registry. The default is the
 * global registry.
 */
export function registerDatastoreProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [datastoreModule]);
}
