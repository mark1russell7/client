/**
 * The procedures of @procedures/powershell as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary, because each procedure uses `shell.run`.
 */

import { defineModule, definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createPowershellProcedures, powershellProcedures, type PowershellProceduresOptions } from "./procedures.js";

const powershellPackage: PackageDefinition = definePackage("@procedures/powershell", powershellProcedures, [shellModule]);

export const powershellModule: ProcedureModule = powershellPackage.module;

export default powershellModule;

/**
 * This function gives the module with the settings of the host: the default edition, the program
 * of each edition and the search for a program. Without options, it gives `powershellModule`.
 *
 * ```ts
 * createRegistry(createPowershellModule({ edition: "core", executables: { core: "/opt/microsoft/powershell/7/pwsh" } }));
 * ```
 */
export function createPowershellModule(options: PowershellProceduresOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return powershellModule;
  return defineModule("@procedures/powershell", createPowershellProcedures(options), [shellModule]);
}

/**
 * This function registers the procedures of @procedures/powershell in a registry. The default is
 * the global registry.
 */
export const registerPowershellProcedures: PackageDefinition["register"] = powershellPackage.register;
