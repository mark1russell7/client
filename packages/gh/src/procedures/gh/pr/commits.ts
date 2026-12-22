/**
 * gh.pr.commits procedure
 *
 * The newest commits of a pull request, with one GraphQL query
 */

import type { ProcedureContext } from "@procedures/client";
import { pullKey, readPullCommits } from "../../../states.js";
import type { GhPrCommitsInput, GhPrCommitsOutput } from "../../../types.js";
import { ghApi } from "../api.js";
import { GhError } from "../shared.js";

/**
 * This function gives the newest commits of a pull request, each with its count of parents and its committer time. It
 * throws a GhError when GitHub does not find the pull request, or when a commit of the answer does not have its fields.
 */
export async function ghPrCommits(input: GhPrCommitsInput, ctx: ProcedureContext): Promise<GhPrCommitsOutput> {
  const pull = { repo: input.repo, number: input.pr };
  const send = async (query: string): Promise<unknown> =>
    (await ghApi({ endpoint: "graphql", method: "POST", fields: { query }, cwd: input.cwd, timeoutMs: input.timeoutMs }, ctx)).data;
  const read = (await readPullCommits([pull], send, input.last)).get(pullKey(pull));
  if (read === "missing") throw new GhError(`gh pr commits: GitHub does not find ${pullKey(pull)}`, 1, "");
  if (!read) throw new GhError(`gh pr commits: the answer has no full list of the commits of ${pullKey(pull)}`, 1, "");
  return { total: read.total, commits: [...read.commits] };
}
