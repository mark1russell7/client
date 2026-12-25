/**
 * gh.run.tests procedure
 *
 * The time of each test file of a workflow run, from the logs of its jobs
 */

import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { ghLogReader } from "../../../log-read.js";
import { testFilesOfLog } from "../../../test-log.js";
import type { GhRunTestFile, GhRunTestJob, GhRunTestsInput, GhRunTestsOutput } from "../../../types.js";
import { ghApi } from "../api.js";
import { GhError, runGh } from "../shared.js";

/** The most jobs of one call. Each job costs one request and one log. */
export const TEST_JOBS_MOST = 30;

const JOBS = z.array(z.object({ jobs: z.array(z.object({ id: z.number(), name: z.string(), status: z.string(), conclusion: z.string().nullable() })) }));

/**
 * This function reads the log of each completed job of a run and gives the test files of each one. GitHub keeps no log of a job whose
 * machine went away (HTTP 404). Such a job has `read: false`, and each other failure is an error.
 */
export async function ghRunTests(input: GhRunTestsInput, ctx: ProcedureContext): Promise<GhRunTestsOutput> {
  const { repo, cwd, timeoutMs, run, name } = input;
  const common = { repo, cwd, timeoutMs };
  const { data } = await ghApi({ ...common, endpoint: `repos/{owner}/{repo}/actions/runs/${run}/jobs`, fields: { per_page: 100 }, paginate: true }, ctx);
  const completed = JOBS.parse(data).flatMap(({ jobs }) => jobs).filter((job) => job.status === "completed" && job.conclusion !== "skipped" && (name === undefined || job.name.includes(name)));
  if (completed.length > TEST_JOBS_MOST) throw new Error(`gh.run.tests: ${completed.length} jobs of the run ${run} match, and one call reads at most ${TEST_JOBS_MOST}. Give a part of the name of the jobs`);
  const read = ghLogReader((args) => runGh([...args], common, ctx, repo === undefined ? undefined : { GH_REPO: repo }));
  const jobs: GhRunTestJob[] = [];
  const files: GhRunTestFile[] = [];
  for (const job of completed) {
    let log: string | null = null;
    try {
      log = await read(["api", `repos/{owner}/{repo}/actions/jobs/${job.id}/logs`, "--method", "GET"]);
    } catch (error) {
      if (!(error instanceof GhError && /\bHTTP 404\b/.test(error.stderr))) throw error;
    }
    const own = log === null ? [] : testFilesOfLog(log.split(/\r?\n/));
    const seconds = Math.round(own.reduce((sum, file) => sum + file.seconds, 0) * 1000) / 1000;
    jobs.push({ job: job.id, name: job.name, conclusion: job.conclusion, read: log !== null, files: own.length, seconds });
    files.push(...own.map((file) => ({ ...file, job: job.id })));
  }
  return { run, jobs, files };
}
