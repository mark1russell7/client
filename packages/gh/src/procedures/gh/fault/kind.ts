/**
 * gh.fault.kind procedure
 *
 * Tell the kind of the fault of a command that read from GitHub. It runs no command.
 */

import { commandFault } from "../../../read-fault.js";
import type { GhFaultKindInput, GhFaultKindOutput } from "../../../types.js";

/**
 * Tell the kind of the fault of a command that read from GitHub
 */
export async function ghFaultKind(input: GhFaultKindInput): Promise<GhFaultKindOutput> {
  const fault = commandFault({ code: input.code, stdout: input.stdout ?? "", stderr: input.stderr ?? "" });
  return fault === null ? {} : { fault: { kind: fault.kind, text: fault.text, away: fault.away === true } };
}
