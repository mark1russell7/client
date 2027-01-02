/**
 * git.nameStatus procedure
 *
 * The changed paths with their status, from `git diff --name-status -z`. With `-z`, each path is exact: no quotes, no
 * escapes, a path with a space or with non-ASCII bytes stays as it is. A rename or a copy gives its old path and its new
 * path in two fields.
 */

import { gitArg } from "./args.js";
import { git, zFields, type GitContext } from "./run.js";
import type { GitNameStatusEntry, GitNameStatusInput, GitNameStatusKind, GitNameStatusOutput } from "../../types.js";

/** The kind of each status letter that git documents (`git diff`, "--diff-filter"). The letter B is not here: it is unknown. */
const KINDS: Readonly<Record<string, GitNameStatusKind>> = {
  A: "added",
  M: "modified",
  D: "deleted",
  R: "renamed",
  C: "copied",
  T: "typechange",
  U: "unmerged",
};

/**
 * This function reads the output of `git diff --name-status -z`, with or without `--no-renames`. Each entry has its
 * kind, its status letter, its exact path and, for a rename or a copy, its old path in `from` and its similarity in `score`.
 * With `--no-renames`, git gives a rename as a delete and an add, and the parser gives the same two entries.
 *
 * A status letter that git does not document gives the kind "deleted": the caller then counts the path as a removed
 * path, and it never takes the path for a file that exists. A status with no path after it (a text cut between two fields) ends the
 * parse. The parser cannot see a text cut inside a path: git ends each field with a NUL byte, so the caller gives the whole output.
 *
 * @example
 * ```ts
 * const out = await git(["diff", "--name-status", "-z", "main", "HEAD"]);
 * const touched = parseNameStatus(out).flatMap((entry) => (entry.from === undefined ? [entry.path] : [entry.from, entry.path]));
 * ```
 */
export function parseNameStatus(output: string): GitNameStatusEntry[] {
  const fields = zFields(output);
  const entries: GitNameStatusEntry[] = [];
  for (let i = 0; i < fields.length; i++) {
    const code = fields[i]!;
    if (code === "") continue;
    const letter = code[0]!;
    const known = KINDS[letter];
    if (letter === "R" || letter === "C") {
      const from = fields[i + 1];
      const path = fields[i + 2];
      if (from === undefined || path === undefined) break;
      i += 2;
      const score = /^\d+$/.test(code.slice(1)) ? Number(code.slice(1)) : undefined;
      entries.push({ status: known ?? "deleted", code: letter, path, from, ...(score === undefined ? {} : { score }) });
      continue;
    }
    const path = fields[i + 1];
    if (path === undefined) break;
    i += 1;
    entries.push({ status: known ?? "deleted", code: known === undefined ? code : letter, path });
  }
  return entries;
}

/**
 * This function gives the arguments of `git diff --name-status -z` for an input. The separator `--`
 * is always there: git then reads `ref` and `to` as revisions. Without it, two paths outside the
 * working tree make a comparison of files.
 */
export function nameStatusArgs(input: GitNameStatusInput): string[] {
  const { ref, to, staged, renames, paths } = input;
  const selection: string[] = [];
  if (staged) selection.push("--cached");
  if (ref) selection.push(gitArg("ref", ref));
  if (to) selection.push(gitArg("to", to));
  return ["diff", "--name-status", "-z", renames ? "--find-renames" : "--no-renames", ...selection, "--", ...(paths ?? [])];
}

/** Show the changed paths with their status. */
export async function gitNameStatus(input: GitNameStatusInput, ctx: GitContext = {}): Promise<GitNameStatusOutput> {
  return { entries: parseNameStatus(await git(nameStatusArgs(input), { cwd: input.cwd, signal: ctx.signal })) };
}
