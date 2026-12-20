/**
 * The procedures of @procedures/systemctl as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary, because each procedure uses `shell.run`.
 */

import { defineModule, definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createSystemctlProcedures, systemctlProcedures, type SystemctlProceduresOptions } from "./procedures.js";

const systemctlPackage: PackageDefinition = definePackage("@procedures/systemctl", systemctlProcedures, [shellModule]);

export const systemctlModule: ProcedureModule = systemctlPackage.module;

export default systemctlModule;

/** This function gives the module with the settings of the host. Without options, it gives `systemctlModule`. */
export function createSystemctlModule(options: SystemctlProceduresOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return systemctlModule;
  return defineModule("@procedures/systemctl", createSystemctlProcedures(options), [shellModule]);
}

/** This function registers the procedures of @procedures/systemctl in a registry. The default is the global registry. */
export const registerSystemctlProcedures: PackageDefinition["register"] = systemctlPackage.register;
