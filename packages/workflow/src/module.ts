/**
 * The procedures of @procedures/workflow as data. Importing this file registers nothing.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/workflow
 */

import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";

export const workflowModule: ProcedureModule = defineModule("@procedures/workflow", []);

export default workflowModule;

/**
 * This function registers the procedures of @procedures/workflow in a registry. The default is the
 * global registry.
 */
export function registerWorkflowProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [workflowModule]);
}
