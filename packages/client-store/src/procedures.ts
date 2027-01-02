/**
 * Every procedure of the package: procedure.register (the synced registry) and the procedures of
 * the program store (procedure.store, load, sync and remote).
 */

import type { AnyProcedure } from "@procedures/client";
import { procedureRegisterProcedure } from "./storage/procedures.js";
import { programStoreProcedures } from "./program-store/procedures.js";

/** All the procedures of client-store. */
export const procedureStorageProcedures: AnyProcedure[] = [procedureRegisterProcedure, ...programStoreProcedures];

/**
 * All the procedures of client-store as a module.
 *
 * @deprecated Use `storeModule`, the same procedures as a `ProcedureModule`. The next MINOR removes this name.
 */
export const procedureStorageModule: { name: string; procedures: AnyProcedure[] } = {
  name: "procedure-storage",
  procedures: procedureStorageProcedures,
};
