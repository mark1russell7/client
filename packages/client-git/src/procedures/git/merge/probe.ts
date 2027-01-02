/**
 * git.merge.probe procedure
 *
 * Test the merge of a pull request into its base branch, in a bare cache. No checkout changes. A conflict is a result, not
 * an error.
 */

import { resolve } from "node:path";
import { gitArg } from "../args.js";
import { remoteUrlUnderGitLimits } from "../limits.js";
import { pathInGitRoot, remoteUrlInGitRoot } from "../root.js";
import { gitAnswerCode, gitTry, type GitContext } from "../run.js";
import { probeMerge, type ProbeRun } from "../../../merge-probe.js";
import type { GitMergeProbeInput, GitMergeProbeOutput } from "../../../types.js";

/**
 * Test the merge of a pull request
 */
export async function gitMergeProbe(input: GitMergeProbeInput, ctx: GitContext = {}): Promise<GitMergeProbeOutput> {
  // Under a root, the cache is in the root
  const cache = await pathInGitRoot(resolve(input.cwd ?? "", input.cache));
  const url = input.url === undefined ? undefined : gitArg("url", remoteUrlUnderGitLimits(remoteUrlInGitRoot(input.url)));
  // The command runs in the folder of the cache, so the rules of a root examine the configuration of the cache
  const run: ProbeRun = async (_cmd, args, options) => {
    const result = await gitTry([...args], { cwd: options?.cwd ?? input.cwd, signal: ctx.signal, env: { ...options?.env }, timeout: options?.timeoutMs });
    return { code: gitAnswerCode(result) ?? null, stdout: result.stdout, stderr: result.error ?? result.stderr };
  };
  const target = { owner: input.owner, repo: input.repo, n: input.number, base: input.base, head: input.head };
  const result = await probeMerge(target, { cache, url }, run);
  if (result.outcome === "failed") throw new Error(`git.merge.probe: ${result.why}`);
  const moved = result.movedTo === undefined ? {} : { movedTo: result.movedTo };
  return result.outcome === "clean" ? { conflict: false, ...moved } : { conflict: true, conflicts: [...result.paths], ...moved };
}
