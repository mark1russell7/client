/**
 * The procedures of @procedures/access as modules. An import of this file registers nothing.
 *
 * - `accessModule` gives the procedures `access.pipeline.*`, `access.model.diff` and `access.flow.check`. They need no store.
 * - `createPeopleModule` gives the module of the procedures `access.people.*` of one store. The logic is `peopleProcedures`.
 * - The people procedures need a store and the caller of each call, so the package has no default people module. Each host makes its module.
 */

import { defineModule, definePackage, type PackageDefinition, type ProcedureModule } from "@procedures/client/browser";
import { accessProcedures } from "./procedures.js";
import { peopleProcedures, type PeopleProceduresOptions } from "./people.js";

const accessPackage: PackageDefinition = definePackage("@procedures/access", accessProcedures);

export const accessModule: ProcedureModule = accessPackage.module;

export default accessModule;

/** This function registers the procedures of @procedures/access in a registry. The default is the global registry. */
export const registerAccessProcedures: PackageDefinition["register"] = accessPackage.register;

/** The name of the module of the procedures `access.people.*`. */
export const PEOPLE_MODULE_NAME = "@procedures/access/people";

/** This function gives the module of the procedures `access.people.*` of a store. A host gives it to `createRegistry` or `registerModules`. */
export function createPeopleModule(options: PeopleProceduresOptions): ProcedureModule {
  return defineModule(PEOPLE_MODULE_NAME, peopleProcedures(options));
}
