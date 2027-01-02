/**
 * git.status procedure
 *
 * Get git status
 *
 * One call of `git status --porcelain=v2 --branch -z` gives the branch, the ahead and behind
 * counts and the files. With `-z`, git writes each path as it is: no quotes, and a rename gives
 * its old path in a separate field (deep dive WRP-7). Before, the procedure read the quoted form,
 * so a path with a space kept its quotes, and a rename gave the text "old -> new" as the path.
 */

import { posix } from "node:path";
import { git, zFields, type GitContext } from "./run.js";
import { changesOf, classifyStatus } from "./porcelain.js";
import type { GitStatusInput, GitStatusOutput, GitStatusFile } from "../../types.js";

/** The text after the first `count` space-separated fields of a line. */
function afterFields(line: string, count: number): string {
  let at = 0;
  for (let i = 0; i < count; i++) at = line.indexOf(" ", at) + 1;
  return line.slice(at);
}

/** This function gives the state of a tracked file from its two status letters. */
const classify = (xy: string): Omit<GitStatusFile, "path" | "from"> => ({ ...classifyStatus(xy), ...changesOf(xy) });

/** This function gives a path from the top of the repository as a path from the folder `prefix` of it. It keeps the end slash of a folder. */
function fromPrefix(prefix: string, path: string): string {
  const relative = posix.relative(`/${prefix}`, `/${path}`);
  return `${relative === "" ? "." : relative}${path.endsWith("/") ? "/" : ""}`;
}

/**
 * This function gives the git status. With `paths`, it gives only the files of those pathspecs.
 * With `pathsFrom: "cwd"`, the paths of the output start at `cwd`, as git.add and git.restore read them.
 * With `untrackedFiles`, git lists the untracked files in that mode: "all" lists each file of a
 * new folder.
 */
export async function gitStatus(input: GitStatusInput, ctx: GitContext = {}): Promise<GitStatusOutput> {
  const args = ["status", "--porcelain=v2", "--branch", "-z"];
  if (input.untrackedFiles !== undefined) args.push(`--untracked-files=${input.untrackedFiles}`);
  // After "--", git reads each value as a pathspec, also a value that starts with "-"
  if (input.paths !== undefined && input.paths.length > 0) args.push("--", ...input.paths);
  const output = await git(args, { cwd: input.cwd, signal: ctx.signal });

  let branch = "HEAD";
  let ahead = 0;
  let behind = 0;
  const files: GitStatusFile[] = [];
  const lines: string[] = [];

  const fields = zFields(output);
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i]!;
    if (field.startsWith("# branch.head ")) {
      const head = field.slice("# branch.head ".length);
      branch = head === "(detached)" ? "HEAD" : head;
    } else if (field.startsWith("# branch.ab ")) {
      const match = /\+(\d+) -(\d+)/.exec(field);
      ahead = Number(match?.[1] ?? 0);
      behind = Number(match?.[2] ?? 0);
    } else if (field.startsWith("1 ")) {
      // 1 XY sub mH mI mW hH hI path
      const xy = field.slice(2, 4);
      const path = afterFields(field, 8);
      files.push({ path, ...classify(xy) });
      lines.push(`${xy.replace(/\./g, " ")} ${path}`);
    } else if (field.startsWith("2 ")) {
      // 2 XY sub mH mI mW hH hI Xscore path, then the old path in the next field
      const xy = field.slice(2, 4);
      const path = afterFields(field, 9);
      const from = fields[++i] ?? "";
      files.push({ path, from, ...classify(xy) });
      lines.push(`${xy.replace(/\./g, " ")} ${from} -> ${path}`);
    } else if (field.startsWith("u ")) {
      // An unmerged path: u XY sub m1 m2 m3 mW h1 h2 h3 path
      const xy = field.slice(2, 4);
      const path = afterFields(field, 10);
      files.push({ path, ...classifyStatus(xy) });
      lines.push(`${xy} ${path}`);
    } else if (field.startsWith("? ")) {
      const path = field.slice(2);
      files.push({ path, status: "untracked", staged: false });
      lines.push(`?? ${path}`);
    } else if (field.startsWith("! ")) {
      const path = field.slice(2);
      files.push({ path, status: "ignored", staged: false });
      lines.push(`!! ${path}`);
    }
  }

  if (input.pathsFrom === "cwd") {
    // The folder of `cwd` from the top, with an end slash. It is empty at the top
    const prefix = (await git(["rev-parse", "--show-prefix"], { cwd: input.cwd, signal: ctx.signal })).replace(/\r?\n$/, "");
    for (const file of files) {
      file.path = fromPrefix(prefix, file.path);
      if (file.from !== undefined) file.from = fromPrefix(prefix, file.from);
    }
  }

  const result: GitStatusOutput = {
    branch,
    ahead,
    behind,
    files,
    clean: files.length === 0,
  };
  if (input.short) result.lines = lines;
  return result;
}
