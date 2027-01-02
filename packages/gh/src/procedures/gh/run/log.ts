/**
 * gh.run.log procedure
 *
 * The output lines and the error lines of one job of a workflow run
 */

import { trace } from "@opentelemetry/api";
import type { ProcedureContext } from "@procedures/client";
import { ghLogReader } from "../../../log-read.js";
import { jobLogLines, outputLines, readLogLines, type JobLogError } from "../../../job-log.js";
import type { GhRunLogInput, GhRunLogOutput } from "../../../types.js";
import { runGh } from "../shared.js";

/** The most lines of an answer when the input gives no limit. */
const DEFAULT_LIMIT = 200;
/** The most error lines of an answer. */
const MOST_ERRORS = 20;

/** This function gives the error lines of an answer, in the order of the log. A line with the mark of GitHub comes before the others in the choice. */
function shownErrors(errors: readonly JobLogError[]): readonly JobLogError[] {
  const chosen = new Set([...errors.filter(({ marked }) => marked), ...errors.filter(({ marked }) => !marked)].slice(0, MOST_ERRORS));
  return errors.filter((error) => chosen.has(error));
}

/**
 * This function reads the log of a job with `gh api` and gives its steps, its error lines and its last output lines. The echo of
 * each script is not output, so its lines are not in the answer. `gh api` has no `--repo`: the repository goes as `GH_REPO`.
 * The span of the call has the counts of the log, and no text of it.
 */
export async function ghRunLog(input: GhRunLogInput, ctx: ProcedureContext): Promise<GhRunLogOutput> {
  const args = ["api", `repos/{owner}/{repo}/actions/jobs/${input.job}/logs`, "--method", "GET"];
  const read = ghLogReader((all) => runGh([...all], input, ctx, input.repo === undefined ? undefined : { GH_REPO: input.repo }));
  const log = await read(args);
  const lines = jobLogLines(log);
  // One pass gives the steps, the error lines and the groups. The groups tell the output lines.
  const { steps, errors, groups } = readLogLines(lines, { most: Infinity });
  trace.getActiveSpan()?.setAttributes({ "gh.log.lines": lines.length, "gh.log.steps": steps.length, "gh.log.errors": errors.length });
  const { contains } = input;
  const found = outputLines(lines, groups).filter((line) => contains === undefined || line.text.includes(contains));
  return {
    job: input.job,
    steps: steps.map(({ title, seconds }) => ({ title, seconds })),
    errors: shownErrors(errors).map(({ at, text, step, marked }) => ({ at, text, step, marked })),
    errorTotal: errors.length,
    lines: found.slice(-(input.limit ?? DEFAULT_LIMIT)).map(({ index, at, text }) => ({ at, text, step: steps.findIndex((step) => index >= step.from && index < step.to) })),
    total: found.length,
  };
}
