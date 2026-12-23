/**
 * The procedures of @procedures/kube as data. An import of this file registers nothing. The
 * module of `@procedures/shell` is necessary, because each procedure uses `shell.run`.
 */

import { defineModule, definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import shellModule from "@procedures/shell/module";
import { createKubeProcedures, kubeProcedures, type KubeProceduresOptions } from "./procedures.js";

const kubePackage: PackageDefinition = definePackage("@procedures/kube", kubeProcedures, [shellModule]);

export const kubeModule: ProcedureModule = kubePackage.module;

export default kubeModule;

/** This function gives the module with the settings of the host. Without options, it gives `kubeModule`. */
export function createKubeModule(options: KubeProceduresOptions = {}): ProcedureModule {
  if (Object.values(options).every((value) => value === undefined)) return kubeModule;
  return defineModule("@procedures/kube", createKubeProcedures(options), [shellModule]);
}

/** This function registers the procedures of @procedures/kube in a registry. The default is the global registry. */
export const registerKubeProcedures: PackageDefinition["register"] = kubePackage.register;
