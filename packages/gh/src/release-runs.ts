/**
 * `@procedures/gh/release-runs`: the workflow runs that a merge can cancel, for a program that merges pull requests.
 *
 * A release workflow runs on each push to the default branch. A concurrency group keeps one pending run. Thus the pending run of a
 * new merge cancels the older pending run, and the release of that run does not happen. A run in progress is no stop: the run
 * of the merge waits as the one pending run.
 *
 * The caller runs `gh` with the arguments of `releaseRunArgs`, and `releaseReadOf` reads the result. A read that does not parse is no
 * read, and no read holds the merge. A repository with no such workflow on its default branch has no release gate.
 *
 * The functions are pure. This entry point registers no procedures. The procedure of the same read is `gh.run.waiting`.
 */

import { WAITING_RUN_STATES } from "./open-runs.js";
import type { ReadResult } from "./read-fault.js";

/** The file name of the workflow whose pending run a merge can cancel. */
export const RELEASE_WF = "release.yml";

/** The states of a release run that a merge can cancel. */
export const RELEASE_WAITING: ReadonlySet<string> = new Set(WAITING_RUN_STATES);

/** The jq filter of the release runs: one line "<id> <status>" for each run. The backslashes go to jq. */
export const RELEASE_JQ = '.[] | "\\(.databaseId) \\(.status)"';

/** The form of one line of RELEASE_JQ: the id of a run and its status. */
export const RUN_LINE: RegExp = /^\d+ [a-z_]+$/;

/** The error of gh for a repository with no release workflow on its default branch (gh 2.x). */
export const NO_WORKFLOW: RegExp = /^HTTP 404: workflow \S+ not found on the default branch/m;

/**
 * This function gives the arguments of gh for the newest 5 runs of a workflow. A program that holds each merge while a run waits
 * always finds the waiting run among them.
 */
export function releaseRunArgs(repo: string, workflow: string = RELEASE_WF): string[] {
  return ["run", "list", "-R", repo, "--workflow", workflow, "-L", "5", "--json", "databaseId,status", "--jq", RELEASE_JQ];
}

/**
 * This function reads the lines of RELEASE_JQ. It gives the runs that a merge can cancel, or null when a line does not
 * read. A gate that cannot read a run holds the merge.
 */
export function waitingReleases(out: string): string[] | null {
  const lines = out.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.some((line) => !RUN_LINE.test(line))) return null;
  return lines.filter((line) => RELEASE_WAITING.has(line.split(" ")[1] ?? ""));
}

/** The read of the release runs of a repository. */
export type ReleaseRead =
  /** The repository has no release workflow on its default branch. */
  | { readonly kind: "none" }
  /** The runs that a merge can cancel, as "<id> <status>". An empty list lets the merge go on. */
  | { readonly kind: "runs"; readonly waiting: readonly string[] }
  /** No read: the text tells why. */
  | { readonly kind: "no-read"; readonly line: string };

const lastLine = (text: string): string => text.split("\n").map((l) => l.trim()).filter(Boolean).at(-1) ?? "";

/** This function gives the read of one `gh` call with the arguments of `releaseRunArgs`. */
export function releaseReadOf(r: ReadResult): ReleaseRead {
  if (r.code !== 0) {
    if (r.code === 1 && NO_WORKFLOW.test(r.stderr)) return { kind: "none" };
    return { kind: "no-read", line: `gh run list gave no read (exit ${r.code ?? "none"}): ${lastLine(r.stderr) || "no output"}` };
  }
  const waiting = waitingReleases(r.stdout);
  return waiting === null ? { kind: "no-read", line: "gh run list gave a line that is not <id> <status>" } : { kind: "runs", waiting };
}

/** The reason that the release gate holds a merge, or "": `waiting` is the waiting runs, or null with no read. */
export function releaseHold(waiting: readonly string[] | null): string {
  if (waiting === null) return "the release runs did not read";
  return waiting.length === 0 ? "" : `a release run waits (${waiting.join(", ")})`;
}

/** The id of the first waiting run of a read, for a typed wait on it, or undefined. */
export function firstWaitingRun(read: ReleaseRead): string | undefined {
  return read.kind === "runs" ? read.waiting[0]?.split(" ")[0] : undefined;
}
