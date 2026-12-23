/**
 * gh.run.waiting procedure
 *
 * The runs of a workflow that wait, and that the run of a new merge can cancel
 */

import type { ProcedureContext } from "@procedures/client";
import { RELEASE_WF, releaseHold, releaseReadOf, releaseRunArgs } from "../../../release-runs.js";
import type { GhRunWaitingInput, GhRunWaitingOutput } from "../../../types.js";
import { ghArg, GhError, runGh } from "../shared.js";

/**
 * This function reads the newest runs of a workflow and gives the runs that wait. A repository with no such workflow on its default
 * branch is a result. An answer that does not read is an error, so a caller does not take it as "no run waits".
 */
export async function ghRunWaiting(input: GhRunWaitingInput, ctx: ProcedureContext): Promise<GhRunWaitingOutput> {
  const workflow = ghArg("workflow", input.workflow ?? RELEASE_WF);
  let out: string;
  try {
    out = await runGh(releaseRunArgs(ghArg("repo", input.repo), workflow), input, ctx);
  } catch (error) {
    if (error instanceof GhError && releaseReadOf({ code: error.exitCode, stdout: "", stderr: error.stderr }).kind === "none") return { workflow, exists: false, waiting: [] };
    throw error;
  }
  const read = releaseReadOf({ code: 0, stdout: out, stderr: "" });
  if (read.kind !== "runs") throw new Error(`gh.run.waiting: ${read.kind === "no-read" ? read.line : "no answer"}`);
  const waiting = read.waiting.map((line) => {
    const [id = "", status = ""] = line.split(/ /);
    return { run: Number(id), status };
  });
  const hold = releaseHold(read.waiting);
  return { workflow, exists: true, waiting, ...(hold === "" ? {} : { hold }) };
}
