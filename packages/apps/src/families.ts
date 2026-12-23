/**
 * The procedure families of the app SDK, joined with the procedures of a host.
 *
 * The SDK of an app is a set of typed procedures of the platform. The list of the families, the right of each procedure
 * and the check of a call are in `@procedures/access/app-rights`. This package gives them again, and has no copy.
 *
 * That list has no schema. `servedFamilies` joins it with the procedures of a host, and gives their schemas.
 */

import { APP_FAMILIES, type AppFamily, type AppProcedure } from "@procedures/access/app-rights";
import type { ProcedureEntry } from "@procedures/client";

export {
  APP_FAMILIES,
  APP_RIGHTS,
  exposeOfRights,
  permitsProcedure,
  proceduresOfRights,
  readRights,
  refusalOfCall,
  rightOfProcedure,
  rightsOfCall,
  rightsOfProcedures,
  WAITING_FAMILIES,
} from "@procedures/access/app-rights";
export type { AppFamily, AppProcedure, AppRightsNeeds } from "@procedures/access/app-rights";

/** A procedure of the SDK, with the description and the schemas that a host gives. */
export interface ServedProcedure extends AppProcedure {
  /** This value is true when the host has the procedure. A procedure that the host does not have has no more fields. */
  readonly served: boolean;
  /** What the procedure does, in words. */
  readonly description?: string;
  /** The JSON Schema of the input. */
  readonly input?: unknown;
  /** The JSON Schema of the output. */
  readonly output?: unknown;
}

/** A family of the SDK, with the facts that a host gives for each procedure. */
export interface ServedFamily extends Omit<AppFamily, "procedures"> {
  /** The procedures of the family, in the order of the list. */
  readonly procedures: readonly ServedProcedure[];
}

/**
 * This function joins the families with the procedures of a host.
 *
 * @param entries - The procedures of the host, as `describeRegistry` of `@procedures/client` gives them.
 */
export function servedFamilies(entries: readonly ProcedureEntry[]): ServedFamily[] {
  const byName = new Map(entries.map((entry) => [entry.key, entry]));
  return APP_FAMILIES.map(({ name, title, procedures }) => ({
    name,
    title,
    procedures: procedures.map((procedure): ServedProcedure => {
      const entry = byName.get(procedure.name);
      if (entry === undefined) return { ...procedure, served: false };
      return {
        ...procedure,
        served: true,
        ...(entry.description === undefined ? {} : { description: entry.description }),
        ...(entry.input === undefined ? {} : { input: entry.input }),
        ...(entry.output === undefined ? {} : { output: entry.output }),
      };
    }),
  }));
}
