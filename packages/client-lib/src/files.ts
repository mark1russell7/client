/** The file procedures of the host, with the types of `@procedures/fs/types`. */

import type { ProcedureContext } from "@procedures/client";
import type { FsClient } from "@procedures/fs/types";

/** This function gives the client of `ctx` for the calls of `fs.*`. */
export const filesOf = (ctx: ProcedureContext): FsClient => ctx.client;
