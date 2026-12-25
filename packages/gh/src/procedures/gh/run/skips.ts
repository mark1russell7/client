/**
 * gh.run.skips procedure
 *
 * The green runs of a workflow with a skipped job
 */

import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { greenSkipOf, longestSkipStreak } from "../../../green-skips.js";
import type { GhRunSkipsInput, GhRunSkipsOutput } from "../../../types.js";
import { ghApi } from "../api.js";
import { ghArg, ghJson, listArgs, repoArgs } from "../shared.js";

/** The runs of one call when the input gives no count. */
const DEFAULT_RUNS = 20;

const RUNS = z.array(z.object({ databaseId: z.number(), conclusion: z.string().nullable(), createdAt: z.string(), event: z.string() }));
const JOBS = z.array(z.object({ jobs: z.array(z.object({ name: z.string(), conclusion: z.string().nullable() })) }));

/**
 * This function reads the newest green runs of a workflow and the jobs of each one. It gives the runs with a skipped job. A gate
 * summary job, whose name ends with `OK`, does not count, because it reads a skip with its own rule.
 */
export async function ghRunSkips(input: GhRunSkipsInput, ctx: ProcedureContext): Promise<GhRunSkipsOutput> {
  const { workflow, branch, limit, ...common } = input;
  const args = ["run", "list", "--workflow", ghArg("workflow", workflow), "--status", "success", "--json", "databaseId,conclusion,createdAt,event", ...listArgs({ limit: limit ?? DEFAULT_RUNS }), ...repoArgs(input)];
  if (branch !== undefined) args.push("--branch", ghArg("branch", branch));
  const runs = RUNS.parse(await ghJson<unknown>(args, input, ctx));
  const skips: GhRunSkipsOutput["skips"] = [];
  const flags: Array<{ createdAt: string; skipped: boolean }> = [];
  for (const run of runs) {
    const { data } = await ghApi({ ...common, endpoint: `repos/{owner}/{repo}/actions/runs/${run.databaseId}/jobs`, fields: { per_page: 100 }, paginate: true }, ctx);
    const skip = greenSkipOf(run, JOBS.parse(data).flatMap(({ jobs }) => jobs));
    flags.push({ createdAt: run.createdAt, skipped: skip !== null });
    if (skip !== null) skips.push({ run: run.databaseId, createdAt: run.createdAt, event: run.event, skipped: [...skip.skipped], noneRan: skip.noneRan });
  }
  return { runs: runs.length, skips, streak: longestSkipStreak(flags) };
}
