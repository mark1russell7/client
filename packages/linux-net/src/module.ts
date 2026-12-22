/**
 * The procedures of @procedures/linux-net as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary, because each procedure uses `shell.run`.
 */

import { defineModule, definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createLinuxNetProcedures, linuxNetProcedures, type LinuxNetProceduresOptions } from "./procedures.js";

const linuxNetPackage: PackageDefinition = definePackage("@procedures/linux-net", linuxNetProcedures, [shellModule]);

export const linuxNetModule: ProcedureModule = linuxNetPackage.module;

export default linuxNetModule;

/** This function gives the module with the settings of the host. Without options, it gives `linuxNetModule`. */
export function createLinuxNetModule(options: LinuxNetProceduresOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return linuxNetModule;
  return defineModule("@procedures/linux-net", createLinuxNetProcedures(options), [shellModule]);
}

/** This function registers the procedures of @procedures/linux-net in a registry. The default is the global registry. */
export const registerLinuxNetProcedures: PackageDefinition["register"] = linuxNetPackage.register;
