/**
 * gh.run.merged procedure
 *
 * The open runs that test a commit of a merged pull request. GitHub does not stop these runs at the merge, and they hold the runners.
 */

import type { ProcedureContext } from "@procedures/client";
import { z } from "zod";
import { readOpenRuns } from "../../../open-runs.js";
import type { GhRunMergedInput, GhRunMergedOutput } from "../../../types.js";
import { ghApi } from "../api.js";

const PAGE = 100;
/** The most pages of the runs of one state */
const RUN_PAGES_MOST = 5;
/** The most commits that GitHub gives of a pull request */
const COMMITS_MOST = 250;
/** The most commits that one call compares, for a pull request with more commits. Each one costs two requests at most */
const COMPARES_MOST = 20;

const PULL = z.object({ merged: z.boolean(), commits: z.number(), head: z.object({ sha: z.string() }), base: z.object({ ref: z.string(), sha: z.string(), repo: z.object({ full_name: z.string() }).optional() }) });
/** The repository of the head of a run. It is null when the owner deleted the fork. */
const HEAD_REPOSITORY = z.object({ full_name: z.string() }).nullish();
const COMMITS = z.array(z.object({ sha: z.string() }));
const RUNS = z.object({
  total_count: z.number().optional(),
  workflow_runs: z.array(z.object({ head_repository: HEAD_REPOSITORY, id: z.number(), name: z.string().nullish(), head_branch: z.string().nullable(), head_sha: z.string(), event: z.string(), status: z.string(), html_url: z.string() })),
});
const COMPARE = z.object({ ahead_by: z.number() });

/**
 * This function gives the open runs of a merged pull request, also the runs of the pull requests that it joined. It stops no run.
 * A run on the base branch is not in the list. A branch of a fork can have the name of the base branch, and its runs are in the list. A pull request that did not merge is an error, because its runs test open work.
 */
export async function ghRunMerged(input: GhRunMergedInput, ctx: ProcedureContext): Promise<GhRunMergedOutput> {
  const { pr, ...common } = input;
  const get = async (path: string, fields: Record<string, string | number> = {}): Promise<unknown> => (await ghApi({ ...common, endpoint: `repos/{owner}/{repo}/${path}`, fields }, ctx)).data;

  const pull = PULL.parse(await get(`pulls/${pr}`));
  if (!pull.merged) throw new Error(`gh.run.merged: the pull request ${pr} did not merge, so its runs test open work`);

  const { runs: found, cut } = await readOpenRuns("open runs", RUN_PAGES_MOST, async (status, page) => {
    const { total_count: total, workflow_runs: runs } = RUNS.parse(await get("actions/runs", { status, per_page: PAGE, page }));
    return { runs, total };
  });
  if (cut[0] !== undefined) throw new Error(`gh.run.merged: more than ${RUN_PAGES_MOST * PAGE} runs are ${cut[0]}`);
  const isFork = (head: z.infer<typeof HEAD_REPOSITORY>): boolean => head === null || (head !== undefined && pull.base.repo !== undefined && head.full_name !== pull.base.repo.full_name);
  const open = found.filter((run) => run.head_branch !== pull.base.ref || isFork(run.head_repository));

  const own = new Set([pull.head.sha]);
  for (let page = 1; open.length > 0 && page <= Math.ceil(Math.min(pull.commits, COMMITS_MOST) / PAGE); page++) {
    for (const { sha } of COMMITS.parse(await get(`pulls/${pr}/commits`, { per_page: PAGE, page }))) own.add(sha);
  }
  // GitHub cuts the list of the commits. Then a comparison tells if the head has the commit of a run and the base does not
  const others = pull.commits > COMMITS_MOST ? [...new Set(open.map((run) => run.head_sha))].filter((sha) => !own.has(sha)) : [];
  const ahead = async (from: string, to: string): Promise<number> => COMPARE.parse(await get(`compare/${from}...${to}`, { per_page: 1 })).ahead_by;
  for (const sha of others.slice(0, COMPARES_MOST)) {
    if ((await ahead(pull.head.sha, sha)) === 0 && (await ahead(pull.base.sha, sha)) > 0) own.add(sha);
  }

  const runs = open
    .filter((run) => own.has(run.head_sha))
    .map((run) => ({ run: run.id, workflow: run.name ?? "", branch: run.head_branch ?? "", event: run.event, status: run.status, url: run.html_url }));
  return { pr, runs, unread: Math.max(0, others.length - COMPARES_MOST) };
}
