/**
 * The procedures of @procedures/ps as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary, because each procedure uses `shell.run`.
 */

import { defineModule, definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createPsProcedures, psProcedures, type PsProceduresOptions } from "./procedures.js";

const psPackage: PackageDefinition = definePackage("@procedures/ps", psProcedures, [shellModule]);

export const psModule: ProcedureModule = psPackage.module;

export default psModule;

/** This function gives the module with the settings of the host. Without options, it gives `psModule`. */
export function createPsModule(options: PsProceduresOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return psModule;
  return defineModule("@procedures/ps", createPsProcedures(options), [shellModule]);
}

/** This function registers the procedures of @procedures/ps in a registry. The default is the global registry. */
export const registerPsProcedures: PackageDefinition["register"] = psPackage.register;
