/**
 * git.show procedure
 *
 * Show a commit, or a file at a commit (roadmap R40).
 *
 * The procedure first resolves the ref to its commit, so a tag gives its commit and not the text
 * of the tag object. A merge commit gives its changes against its first parent.
 */

import { isUtf8 } from "node:buffer";
import { parseNumstat } from "./diff.js";
import { git, type GitContext } from "./run.js";
import { commitOf } from "./refs.js";
import type { GitShowInput, GitShowOutput } from "../../types.js";

// The one character that a commit message cannot hold
const FIELD = "\0";

/**
 * Show a commit, or a file at a commit
 */
export async function gitShow(input: GitShowInput, ctx: GitContext = {}): Promise<GitShowOutput> {
  const ref = input.ref ?? "HEAD";
  const run = { cwd: input.cwd, signal: ctx.signal };
  const hash = await commitOf(ref, run);

  // A file at the commit: `<hash>:<path>` starts with the hash, so a path that starts with "-"
  // stays a path
  if (input.path !== undefined) {
    // One character of latin1 is one byte, so a file that is no text keeps its bytes
    const bytes = Buffer.from(await git(["show", `${hash}:${input.path}`], { ...run, encoding: "latin1" }), "latin1");
    const file = { ref, hash, path: input.path };
    return isUtf8(bytes) ? { ...file, content: bytes.toString("utf8") } : { ...file, content: bytes.toString("base64"), encoding: "base64", binary: true };
  }

  const format = `--format=${["%H", "%h", "%an", "%ae", "%ci", "%s", "%b"].join("%x00")}`;
  const [, shortHash = "", author = "", email = "", date = "", message = "", body = ""] = (
    await git(["show", "-s", format, hash], run)
  ).split(FIELD);

  const changes = ["show", "--format=", "--diff-merges=first-parent"];
  const files = parseNumstat(await git([...changes, "--numstat", "-z", hash], run));
  const result: GitShowOutput = {
    ref,
    hash,
    shortHash,
    author,
    email,
    date,
    message,
    body: body.replace(/\n+$/, ""),
    files,
    additions: files.reduce((sum, file) => sum + file.additions, 0),
    deletions: files.reduce((sum, file) => sum + file.deletions, 0),
  };
  if (!input.stat) {
    result.diff = (await git([...changes, "--patch", hash], run)).replace(/^\n/, "");
  }
  return result;
}
