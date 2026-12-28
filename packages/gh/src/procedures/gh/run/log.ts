/**
 * gh.run.log procedure
 *
 * The output lines of one job of a workflow run
 */

import type { ProcedureContext } from "@procedures/client";
import { ghLogReader } from "../../../log-read.js";
import { jobLogLines, jobLogSteps, outputLines } from "../../../job-log.js";
import type { GhRunLogInput, GhRunLogOutput } from "../../../types.js";
import { runGh } from "../shared.js";

/** The most lines of an answer when the input gives no limit. */
const DEFAULT_LIMIT = 200;

/**
 * This function reads the log of a job with `gh api` and gives its steps and its last output lines. The echo of each script is
 * not output, so its lines are not in the answer. `gh api` has no `--repo`: the repository goes as `GH_REPO`.
 */
export async function ghRunLog(input: GhRunLogInput, ctx: ProcedureContext): Promise<GhRunLogOutput> {
  const args = ["api", `repos/{owner}/{repo}/actions/jobs/${input.job}/logs`, "--method", "GET"];
  const read = ghLogReader((all) => runGh([...all], input, ctx, input.repo === undefined ? undefined : { GH_REPO: input.repo }));
  const log = await read(args);
  const lines = jobLogLines(log);
  const steps = jobLogSteps(lines);
  const { contains } = input;
  const found = outputLines(lines).filter((line) => contains === undefined || line.text.includes(contains));
  return {
    job: input.job,
    steps: steps.map(({ title, seconds }) => ({ title, seconds })),
    lines: found.slice(-(input.limit ?? DEFAULT_LIMIT)).map(({ index, at, text }) => ({ at, text, step: steps.findIndex((step) => index >= step.from && index < step.to) })),
    total: found.length,
  };
}
