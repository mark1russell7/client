/**
 * git.log procedure
 *
 * Show commit log
 */

import { gitArg } from "./args.js";
import { git, zFields, type GitContext } from "./run.js";
import type { GitLogInput, GitLogOutput, GitLogCommit } from "../../types.js";

/** The fields of one commit. A NUL ends each field, because it is the one character that a commit message cannot hold. */
const FIELDS = ["%H", "%h", "%an", "%ae", "%ci", "%s"] as const;

/**
 * Show commit log
 */
export async function gitLog(input: GitLogInput, ctx: GitContext = {}): Promise<GitLogOutput> {
  const { count, ref, cwd } = input;

  const names = input.body ? [...FIELDS, "%b"] : FIELDS;
  // With -z, a NUL ends the last field of a commit too
  const args = ["log", "-z", `-n${count}`, `--format=${names.join("%x00")}`];
  if (ref) args.push(gitArg("ref", ref));

  const fields = zFields(await git(args, { cwd, signal: ctx.signal }));
  const commits: GitLogCommit[] = [];
  for (let at = 0; at < fields.length; at += names.length) {
    const [hash = "", shortHash = "", author = "", email = "", date = "", message = "", body = ""] = fields.slice(at, at + names.length);
    commits.push({ hash, shortHash, author, email, date, message, ...(input.body && { body: body.replace(/\n+$/, "") }) });
  }

  const result: GitLogOutput = { commits };
  if (input.oneline) {
    result.lines = commits.map((commit) => `${commit.shortHash} ${commit.message}`);
  }
  return result;
}
