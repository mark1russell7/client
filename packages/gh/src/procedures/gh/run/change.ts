/**
 * gh.run.change procedure
 *
 * The change that the run of this step examines
 */

import { changeOfRun, liveBodyOf, runChangeReads } from "../../../run-change.js";
import type { GhRunChangeInput, GhRunChangeOutput } from "../../../types.js";

/**
 * This function gives the change of the run from the environment of the step, and the live body when the input asks for it. A run
 * with no pull request gives no change. It throws when a read fails, so a gate is then red.
 */
export async function ghRunChange(input: GhRunChangeInput): Promise<GhRunChangeOutput> {
  const change = changeOfRun(runChangeReads(input.cwd));
  if (change === null) return {};
  if (input.live !== true) return { change: { ...change }, source: "event" };
  const { body, source, note } = await liveBodyOf(change);
  return { change: { ...change, body }, source, ...(note === "" ? {} : { note }) };
}
