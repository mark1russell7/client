/**
 * The procedures of @procedures/media as data. Importing this file registers nothing.
 * The package has no procedures yet, so it has no ./register entry. The store and the procedures of the peer come in MD1 PR 2.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/media
 */

import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";

export const mediaModule: ProcedureModule = defineModule("@procedures/media", []);

export default mediaModule;

/**
 * This function registers the procedures of @procedures/media in a registry. The default is the
 * global registry.
 */
export function registerMediaProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [mediaModule]);
}
