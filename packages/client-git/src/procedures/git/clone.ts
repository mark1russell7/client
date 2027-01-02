/**
 * git.clone procedure
 *
 * Clone repository
 */

import { join } from "node:path";
import { gitArg } from "./args.js";
import { git, type GitContext } from "./run.js";
import { remoteUrlUnderGitLimits } from "./limits.js";
import { pathInGitRoot, remoteUrlInGitRoot } from "./root.js";
import type { GitCloneInput, GitCloneOutput } from "../../types.js";

/** The characters between two folders of a path: also `\` on Windows. */
const SLASH = process.platform === "win32" ? "[/\\\\]" : "/";

/**
 * This function gives the folder that git chooses for a clone of a URL with no `dest`. It follows the rule of git: the last
 * part of the path, with no slash, `/.git`, `.git` or `.bundle` at the end. A colon separates too, as in `host:app`. A URL
 * with only a host gives the host, with no user and no port.
 */
export function cloneFolderOf(url: string): string {
  const slashes = new RegExp(`(?:${SLASH}|\\s)+$`);
  let path = url.replace(/^.*?:\/\//s, "").replace(new RegExp(`^(?:(?!${SLASH}).)*@`, "s"), "").replace(slashes, "");
  path = path.replace(new RegExp(`(?<=.)${SLASH}\\.git$`), "").replace(slashes, "");
  if (!new RegExp(SLASH).test(path)) path = path.replace(/:\d*$/, "");
  const last = path.split(new RegExp(`${SLASH}|:`)).at(-1) ?? "";
  return last.replace(/\.(?:git|bundle)$/, "");
}

/**
 * Clone repository
 */
export async function gitClone(input: GitCloneInput, ctx: GitContext = {}): Promise<GitCloneOutput> {
  const { url, dest, branch, depth, cwd } = input;

  // Determine destination directory
  const destDir = dest || cloneFolderOf(url);
  const fullPath = cwd ? join(cwd, destDir) : destDir;
  // Under a root, the folder of the clone is in the root, also when it comes from the URL ("..")
  await pathInGitRoot(fullPath);
  remoteUrlUnderGitLimits(remoteUrlInGitRoot(url));

  const args: string[] = ["clone"];
  if (branch) args.push("-b", branch);
  if (depth) args.push("--depth", String(depth));
  args.push("--", gitArg("url", url), gitArg("dest", destDir));

  await git(args, { cwd, signal: ctx.signal });

  // Get the branch that was checked out
  const clonedBranch = (await git(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: fullPath, signal: ctx.signal })).trim();

  return { path: fullPath, branch: clonedBranch };
}
