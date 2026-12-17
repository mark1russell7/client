/**
 * The expose rule of the host on the sources of a draw.
 *
 * A source of the kind `procedure` names a procedure, and the caller can have no right to call it. The server applies its
 * expose rule to a nested call through the client of the call. But an output from a cache, or from an adapter that reads
 * the data itself, starts no nested call. Thus the pages ask the rule before each read: a draw reads only what its caller
 * can read with a direct call.
 */

import { keyToPath, type ProcedureContext } from "@procedures/client";
import type { SourceRequest } from "@mark1russell7/splay/bind";

/** The kind of a source that is a procedure. The actions of a page start their calls through it too. */
export const PROCEDURE_SOURCE = "procedure";

/** The expose rule of a call: true for each procedure that its caller can call. With no rule, each procedure is open. */
export type ExposeRule = ProcedureContext["expose"];

/**
 * This function gives the words of the refusal of a source whose procedure the caller cannot call, or `undefined`. The
 * words do not name the procedure, and they are the same for an absent one.
 */
export function exposeRefusal(source: Pick<SourceRequest, "kind" | "name">, expose: ExposeRule): string | undefined {
  if (expose === undefined || source.kind !== PROCEDURE_SOURCE || expose(keyToPath(source.name))) return undefined;
  return "you cannot call the procedure of this source";
}
