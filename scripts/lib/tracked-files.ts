/** The tracked files of the repository with their text, for the checks that read the source of each package. */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./workspace.ts";

/** One tracked file. */
export interface TrackedFile {
  /** The path from the root of the repository, with `/` */
  readonly path: string;
  readonly text: string;
}

/** This function gives the tracked files that match a git pattern, with their text. A deleted file is not there. */
export function trackedFiles(...patterns: readonly string[]): TrackedFile[] {
  const list = execFileSync("git", ["ls-files", "-z", "--", ...patterns], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return list.split("\0").filter((path) => path !== "" && existsSync(join(root, path))).map((path) => ({ path, text: readFileSync(join(root, path), "utf8") }));
}
