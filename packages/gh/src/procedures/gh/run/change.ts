/**
 * gh.run.change procedure
 *
 * The change that the run of this step examines
 */

import { changeOfRun, liveBodyOf, noChangeReason, runChangeReads } from "../../../run-change.js";
import type { GhRunChangeInput, GhRunChangeOutput } from "../../../types.js";

/**
 * This function gives the change of the run from the environment of the step, and the live body when the input asks for it. A run
 * with no change to `HEAD` gives the reason. It throws when a read fails, so a gate is then red.
 */
export async function ghRunChange(input: GhRunChangeInput): Promise<GhRunChangeOutput> {
  const reads = runChangeReads(input.cwd, input.variables);
  const change = changeOfRun(reads);
  if (change === null) return { reason: noChangeReason(reads.env) };
  if (input.live !== true) return { change: { ...change }, source: "event" };
  const { body, source, note } = await liveBodyOf(change);
  return { change: { ...change, body }, source, ...(note === "" ? {} : { note }) };
}
