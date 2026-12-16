/**
 * The rights of a call that an app makes, as plain functions.
 *
 * An app gets no right of its own. Its manifest names the rights that it needs, and each caller has rights. A call has
 * only the rights that are in the two lists. No right gives another right: `tables.write` does not give `tables.read`.
 */

import { APP_FAMILIES, rightOfProcedure } from "./families.js";
import type { AppNeeds } from "./types.js";

/**
 * This function gives the rights of a call: the needs of the app that the caller also has. The result has the order of
 * the needs, and each right comes one time. An app with no `rights` in its needs gets no right.
 *
 * @param needs - The needs part of the manifest of the app.
 * @param callerRights - The names of the rights of the caller.
 */
export function rightsOfCall(needs: Pick<AppNeeds, "rights">, callerRights: readonly string[]): string[] {
  const caller = new Set(callerRights);
  return [...new Set(needs.rights ?? [])].filter((right) => caller.has(right));
}

/**
 * This function tells if the rights of a call permit a procedure. It refuses each procedure outside the families, also
 * with each right.
 *
 * @param rights - The result of `rightsOfCall`.
 * @param procedure - The name of the procedure, for example `datastore.rowSave`.
 */
export function permitsProcedure(rights: readonly string[], procedure: string): boolean {
  const right = rightOfProcedure(procedure);
  return right !== undefined && rights.includes(right);
}

/** This function gives the names of the procedures that the rights of a call permit, in the order of the families. */
export function proceduresOfRights(rights: readonly string[]): string[] {
  return APP_FAMILIES.flatMap((family) => family.procedures.map((procedure) => procedure.name)).filter((name) => permitsProcedure(rights, name));
}
