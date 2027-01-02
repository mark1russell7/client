/**
 * `@procedures/git/change-notes`: the change notes of Changesets that wait on a branch, and the age of the oldest one.
 *
 * A finished change reaches its users only with a release. When a release starts by hand, a change note can wait for days
 * and nobody sees it. These functions give the wait from git, with no registry and no clock of their own.
 *
 * - A release deletes the notes that it takes. Thus a note in the tree of the branch waits for a release.
 * - In the prerelease mode, a release keeps its notes: it names them in `pre.json`, or it moves them to the folder `pre`.
 *   The reader leaves those notes out. When the mode is `exit`, they wait for the stable release, so the reader takes them.
 * - The time of a note is the time when it came to the branch: the commit of the first-parent history that added it.
 *   A merge gives the time of the merge, and not the time of the commit on the merged branch.
 * - An empty note names no package. It asks for no release, so `oldestChangeNote` does not count it.
 *
 * This entry point registers no procedures.
 */

import { readObjectsOrThrow } from "./objects.js";
import { gitArg } from "./procedures/git/args.js";
import { git, type GitContext } from "./procedures/git/run.js";

/** The folder of the change notes, from the top of the repository. */
export const CHANGE_NOTE_FOLDER = ".changeset";

/** One change note on a branch. */
export interface ChangeNote {
  /** The path from the top of the repository, for example `.changeset/brave-dogs-run.md`. */
  readonly path: string;
  /** The time when the note came to the branch, as an ISO text in UTC. */
  readonly addedAt: string;
  /** The packages that get a new version from the note. An empty note has none. */
  readonly packages: readonly string[];
}

/** A change note with its wait. */
export interface WaitingChangeNote extends ChangeNote {
  /** The time from `addedAt` to the time of the question, in milliseconds. A note from the future has 0. */
  readonly ageMs: number;
}

/** The Markdown files of the folder that Changesets does not read: the README in each case, and three files of instructions. */
const NO_NOTE = /^(?:[Rr][Ee][Aa][Dd][Mm][Ee]|AGENTS|CLAUDE|GEMINI)\.md$/;

/**
 * This function tells if a path is a change note: a Markdown file directly in the folder. It uses the rule of Changesets, so a
 * name with a dot at the start and the files of instructions are no notes.
 */
export function isChangeNote(path: string): boolean {
  const name = /^\.changeset\/([^./][^/]*\.md)$/.exec(path)?.[1];
  return name !== undefined && !NO_NOTE.test(name);
}

/** This function makes the error of a file that the reader cannot read, with its path. */
const noRead = (path: string, error: unknown): Error => new Error(`No read of ${path}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });

/**
 * This function gives the packages that get a new version from the text of a change note. The bump `none` asks for no version.
 * It throws for a text that it cannot read: such a note is not an empty note, and its wait must not disappear.
 */
export function changeNotePackages(text: string): string[] {
  // Line by line: one expression over the whole text needs a time that grows with the square of its empty lines.
  const lines = text.trimStart().split("\n").map((line) => line.trim());
  const end = lines.indexOf("---", 1);
  if (lines[0] !== "---" || end === -1) throw new Error("The change note has no front matter between two lines ---");
  return lines.slice(1, end).flatMap((line) => {
    if (line === "" || line.startsWith("#")) return [];
    const [, , name, , bump] = /^(["']?)([^"':\s]+)\1\s*:\s*(["']?)(major|minor|patch|none)\3\s*(?:#.*)?$/.exec(line) ?? [];
    if (name === undefined) throw new Error(`The change note has a line that is no package with a bump: ${line}`);
    return bump === "none" ? [] : [name];
  });
}

/**
 * This function gives the change note that waits the longest at a time, with its age. It gives `undefined` when no note
 * asks for a release. A caller compares `ageMs` with its limit.
 *
 * @example
 * ```ts
 * const oldest = oldestChangeNote(notes, Date.now());
 * if (oldest !== undefined && oldest.ageMs > 24 * 60 * 60 * 1000) tell(oldest);
 * ```
 */
export function oldestChangeNote(notes: readonly ChangeNote[], now: number): WaitingChangeNote | undefined {
  let oldest: ChangeNote | undefined;
  for (const note of notes) {
    if (note.packages.length === 0) continue;
    if (oldest === undefined || Date.parse(note.addedAt) < Date.parse(oldest.addedAt)) oldest = note;
  }
  return oldest === undefined ? undefined : { ...oldest, ageMs: Math.max(0, now - Date.parse(oldest.addedAt)) };
}

/** The state of the prerelease mode of Changesets. */
const PRERELEASE_FILE = `${CHANGE_NOTE_FOLDER}/pre.json`;

/** The folder of the notes that a prerelease took, for Changesets 3. */
const USED_FOLDER = `${CHANGE_NOTE_FOLDER}/pre/`;

/** This function gives the path that a note had before a prerelease moved it. */
const pathBeforeMove = (path: string): string => (path.startsWith(USED_FOLDER) ? `${CHANGE_NOTE_FOLDER}/${path.slice(USED_FOLDER.length)}` : path);

/** This function gives the notes of the files that wait for a release. `prerelease` is the text of `pre.json`, when there is one. */
function waitingPaths(files: readonly string[], prerelease: string | undefined): string[] {
  let state: { readonly mode?: string; readonly changesets?: readonly string[] };
  try {
    state = JSON.parse(prerelease ?? "{}") as typeof state;
  } catch (error) {
    throw noRead(PRERELEASE_FILE, error);
  }
  const { mode, changesets = [] } = state;
  // The stable release after the prerelease mode takes each note again
  if (mode === "exit") return files.filter((path) => isChangeNote(pathBeforeMove(path)));
  const used = new Set(changesets.map((name) => `${CHANGE_NOTE_FOLDER}/${name}.md`));
  return files.filter((path) => isChangeNote(path) && !used.has(path));
}

/** This function reads the output of the log in `readChangeNotes`: the last time that each path was added, in seconds. */
function parseAddedTimes(output: string): Map<string, number> {
  const times = new Map<string, number>();
  for (const record of output.split("\x1e").slice(1)) {
    const [head = "", ...paths] = record.split("\0");
    // The log is newest first, so the first time of a path is the last time that it came back
    for (const path of paths.map((one) => one.replace(/^\n/, ""))) if (path !== "" && !times.has(path)) times.set(path, Number(head.trim()));
  }
  return times;
}

/**
 * This function reads the change notes in the tree of a ref, for example `origin/main`. It fetches nothing. It throws
 * for a shallow clone, because its history does not have the time of each note. It also throws for a note that it cannot read.
 */
export async function readChangeNotes(ref: string, options: { readonly cwd?: string | undefined } = {}, ctx: GitContext = {}): Promise<ChangeNote[]> {
  const run = { cwd: options.cwd, signal: ctx.signal };
  const commit = (await git(["rev-parse", "--verify", "--end-of-options", `${gitArg("ref", ref)}^{commit}`], run)).trim();
  const listed = await git(["ls-tree", "-r", "-z", "--name-only", "--full-tree", commit, `${CHANGE_NOTE_FOLDER}/`], run);
  const files = listed.split("\0");
  const paths = waitingPaths(files, files.includes(PRERELEASE_FILE) ? await git(["cat-file", "blob", `${commit}:${PRERELEASE_FILE}`], run) : undefined);
  if (paths.length === 0) return [];
  if ((await git(["rev-parse", "--is-shallow-repository"], run)).trim() === "true") {
    throw new Error("The clone is shallow, so its history does not have the time of each change note. Start git fetch --unshallow first");
  }
  const log = ["log", "-z", "--first-parent", "--diff-merges=first-parent", "--diff-filter=A", "--no-renames", "--name-only", "--format=%x1e%ct"];
  const times = parseAddedTimes(await git([...log, commit, "--", `:(top)${CHANGE_NOTE_FOLDER}`], run));
  const objects = await readObjectsOrThrow(paths.map((path) => `${commit}:${path}`), run);
  return paths.map((path) => {
    const time = times.get(pathBeforeMove(path)) ?? times.get(path), text = objects.get(`${commit}:${path}`)?.body?.toString("utf8");
    if (time === undefined) throw new Error(`The history of ${ref} has no commit that added ${path}`);
    if (text === undefined) throw new Error(`git gave no text of ${path}`);
    try {
      return { path, addedAt: new Date(time * 1000).toISOString(), packages: changeNotePackages(text) };
    } catch (error) {
      throw noRead(path, error);
    }
  });
}
