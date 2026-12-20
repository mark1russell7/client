/**
 * The procedures of @procedures/etcdctl as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary, because each procedure uses `shell.run`.
 */

import { defineModule, definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createEtcdctlProcedures, etcdctlProcedures, type EtcdctlProceduresOptions } from "./procedures.js";

const etcdctlPackage: PackageDefinition = definePackage("@procedures/etcdctl", etcdctlProcedures, [shellModule]);

export const etcdctlModule: ProcedureModule = etcdctlPackage.module;

export default etcdctlModule;

/** This function gives the module with the settings of the host. Without options, it gives `etcdctlModule`. */
export function createEtcdctlModule(options: EtcdctlProceduresOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return etcdctlModule;
  return defineModule("@procedures/etcdctl", createEtcdctlProcedures(options), [shellModule]);
}

/** This function registers the procedures of @procedures/etcdctl in a registry. The default is the global registry. */
export const registerEtcdctlProcedures: PackageDefinition["register"] = etcdctlPackage.register;
