/**
 * The procedures of @procedures/schtasks as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary, because each procedure uses `shell.run`.
 */

import { defineModule, definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createSchtasksProcedures, schtasksProcedures, type SchtasksProceduresOptions } from "./procedures.js";

const schtasksPackage: PackageDefinition = definePackage("@procedures/schtasks", schtasksProcedures, [shellModule]);

export const schtasksModule: ProcedureModule = schtasksPackage.module;

export default schtasksModule;

/**
 * This function gives the module with the settings of the host: the schtasks program. Without
 * options, it gives `schtasksModule`.
 *
 * ```ts
 * createRegistry(createSchtasksModule({ executable: "D:\Windows\System32\schtasks.exe" }));
 * ```
 */
export function createSchtasksModule(options: SchtasksProceduresOptions = {}): ProcedureModule {
  if (options.executable === undefined) return schtasksModule;
  return defineModule("@procedures/schtasks", createSchtasksProcedures(options), [shellModule]);
}

/**
 * This function registers the procedures of @procedures/schtasks in a registry. The default is the
 * global registry.
 */
export const registerSchtasksProcedures: PackageDefinition["register"] = schtasksPackage.register;
