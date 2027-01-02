/** The questions to git about the blobs of some work files: their modes, and their bytes with the filters of `.gitattributes`. */

import { createHash } from "node:crypto";
import { GitError } from "../procedures/git/run.js";
import type { GitSyncRunner } from "../sync.js";

/** The length of the paths of one command. Windows refuses a command line of more than 32,767 characters. */
const PATHS_LENGTH = 20_000;

/** This function starts git and gives its output. It throws a `GitError` when git fails. */
function ask(root: string, args: readonly string[], run: GitSyncRunner, input?: string): Buffer {
  const result = run(root, args, input);
  if (result.exitCode !== 0) throw new GitError([...args], result.exitCode ?? 1, "", result.stderr);
  return result.stdout;
}

/** This function gives the id that git gives to a blob of these bytes, with no filter. */
export const blobId = (bytes: Buffer, sha256: boolean): string => createHash(sha256 ? "sha256" : "sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

/** This function makes groups of paths that fit into one command line. */
function chunks(paths: readonly string[]): string[][] {
  const groups: string[][] = [];
  let length = PATHS_LENGTH;
  for (const path of paths) {
    length += path.length + 3;
    if (length > PATHS_LENGTH) {
      groups.push([]);
      length = path.length + 3;
    }
    groups.at(-1)?.push(path);
  }
  return groups;
}

/** This function gives the mode of each path at `HEAD`, for example `100755` or `120000`. */
export function headModes(root: string, paths: readonly string[], run: GitSyncRunner): Map<string, string> {
  const modes = new Map<string, string>();
  for (const group of chunks(paths)) {
    for (const line of ask(root, ["--literal-pathspecs", "ls-tree", "-z", "--full-tree", "HEAD", "--", ...group], run).toString("utf8").split("\0")) {
      const tab = line.indexOf("\t");
      if (tab > 0) modes.set(line.slice(tab + 1), line.slice(0, line.indexOf(" ")));
    }
  }
  return modes;
}

/**
 * This function gives the blob id that `git add` gives each work file, after the filters and the line ends of the repository. A
 * name with a line end is not in the map: git reads one name from each line.
 */
export function cleanIds(root: string, paths: readonly string[], run: GitSyncRunner): Map<string, string> {
  const names = paths.filter((path) => !/[\r\n]/.test(path));
  if (names.length === 0) return new Map();
  // Git reads a line with a quotation mark at its start as a quoted name
  const lines = names.map((name) => (name.startsWith('"') ? `"${name.replace(/["\\]/g, "\\$&")}"` : name));
  // core.safecrlf=true makes an error of a file with mixed line ends. No blob comes from this question
  const args = ["-c", "core.safecrlf=false", "hash-object", "--stdin-paths"];
  const ids = ask(root, args, run, `${lines.join("\n")}\n`).toString("utf8").trim().split("\n");
  if (ids.length !== names.length) throw new GitError(args, 1, "", "git gave no id for some of the work files");
  return new Map(names.map((name, i) => [name, ids[i] ?? ""]));
}

/** This function gives the bytes that git writes for a blob into the work tree, for example with CRLF line ends. */
export const filteredBlob = (root: string, path: string, oid: string, run: GitSyncRunner): Buffer => ask(root, ["cat-file", "--filters", `--path=${path}`, oid], run);
