/**
 * The procedures of @procedures/access as a module. An import of this file registers nothing.
 *
 * - `createPeopleModule` gives the module of the procedures `access.people.*` of one store. The logic is `peopleProcedures`.
 * - The procedures need a store and the caller of each call, so the package has no default module. Each host makes its module.
 */

import { defineModule, type ProcedureModule } from "@procedures/client/browser";
import { peopleProcedures, type PeopleProceduresOptions } from "./people.js";

/** The name of the module of the procedures `access.people.*`. */
export const PEOPLE_MODULE_NAME = "@procedures/access/people";

/** This function gives the module of the procedures `access.people.*` of a store. A host gives it to `createRegistry` or `registerModules`. */
export function createPeopleModule(options: PeopleProceduresOptions): ProcedureModule {
  return defineModule(PEOPLE_MODULE_NAME, peopleProcedures(options));
}
