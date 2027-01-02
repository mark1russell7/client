/**
 * git.push procedure
 *
 * Push to remote
 */

import { gitArg } from "./args.js";
import { git, gitFailure, gitTry, type GitContext, type GitRunOptions } from "./run.js";
import { branchOf, currentRef } from "./refs.js";
import type { GitPushInput, GitPushOutput } from "../../types.js";

/** One ref of a push, as `git push --porcelain` gives it: the flag, and the old and the new commit of a ref that moved. */
interface PushedRef {
  readonly flag: string;
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}

/** This function reads the first ref of `git push --porcelain`: `<flag>\t<from>:<to>\t<summary>`. */
function pushedRef(output: string): PushedRef | undefined {
  for (const line of output.split(/\r?\n/)) {
    const [flag = "", refs, summary] = line.split("\t");
    if (flag.length !== 1 || refs === undefined || summary === undefined) continue;
    const moved = /^([0-9a-f]+)\.{2,3}([0-9a-f]+)/.exec(summary);
    return { flag, from: moved?.[1], to: moved?.[2] };
  }
  return undefined;
}

/**
 * Push to remote
 */
export async function gitPush(input: GitPushInput, ctx: GitContext = {}): Promise<GitPushOutput> {
  const { branch, force, setUpstream, cwd } = input;
  // The guards run before the first git call: `git rev-list` reads the names too, and a remote
  // or a branch that starts with "-" is an option there.
  const remoteName = gitArg("remote", input.remote ?? "origin");
  if (branch) gitArg("branch", branch);
  const run: GitRunOptions = { cwd, signal: ctx.signal };

  // The current branch if not specified. `git symbolic-ref` reads it in a repository without
  // commits too, so git gives its own error there (roadmap R40). Its full name is not the name of a tag.
  const ref = branch || ((await currentRef(run)) ?? "HEAD");

  // The commits of the pushed branch that no ref of the remote has. The push moves those refs, so this count comes first.
  // A branch can also be a refspec: `<from>:<to>`, and `:<to>` deletes.
  const source = ref.replace(/^\+/, "").split(":")[0] ?? "";
  const countArgs = ["rev-list", "--count", gitArg("branch", source), "--not", `--remotes=${remoteName}`];
  // A wrong name gives no fault here: the push then gives its own error
  const fresh = source === "" ? undefined : await gitTry(countArgs, { ...run, isAnswer: () => true });

  const args: string[] = ["push", "--porcelain"];
  if (setUpstream) args.push("-u");
  if (force) args.push("--force");
  args.push(remoteName, ref);

  const pushed = pushedRef(await git(args, run));

  return { remote: remoteName, branch: branchOf(ref), commits: await commitsOf(pushed) };

  /** This function counts the commits of the pushed ref that the remote did not have. */
  async function commitsOf(moved: PushedRef | undefined): Promise<number> {
    // "=": the remote has the commit already. "-": the push deleted the ref.
    if (moved === undefined || fresh === undefined || moved.flag === "=" || moved.flag === "-") return 0;
    if (moved.from !== undefined && moved.to !== undefined) {
      const count = await gitTry(["rev-list", "--count", moved.to, `^${moved.from}`], { ...run, isAnswer: () => true });
      if (count.success) return Number(count.stdout.trim());
      // After a forced push, this repository can be without the old commit of the remote
    }
    if (!fresh.success) throw gitFailure(countArgs, fresh);
    return Number(fresh.stdout.trim());
  }
}
