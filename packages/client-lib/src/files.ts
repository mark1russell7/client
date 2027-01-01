/** The file procedures of the host, with the types of `@procedures/fs/types`. */

import type { ProcedureContext } from "@procedures/client";
import type { FsClient } from "@procedures/fs/types";

/** This function gives the client of `ctx` for the calls of `fs.*`. */
export const filesOf = (ctx: ProcedureContext): FsClient => ctx.client;

/** The errors of a search that did not see each file: one for each folder of `skipped` of `fs.glob`. */
export const unreadErrors = (skipped: readonly string[] | undefined): string[] =>
  (skipped ?? []).map((folder) => `The system did not let the search read the folder ${folder}`);
