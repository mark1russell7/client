/**
 * git.changeNotes procedure
 *
 * List the change notes of Changesets that wait on a branch for a release, with the oldest one and its age.
 */

import { oldestChangeNote, readChangeNotes } from "../../change-notes.js";
import type { GitContext } from "./run.js";
import type { GitChangeNotesInput, GitChangeNotesOutput } from "../../types.js";

/**
 * List the change notes that wait for a release
 */
export async function gitChangeNotes(input: GitChangeNotesInput, ctx: GitContext = {}): Promise<GitChangeNotesOutput> {
  const notes = (await readChangeNotes(input.ref ?? "HEAD", { cwd: input.cwd }, ctx)).map((note) => ({ ...note, packages: [...note.packages] }));
  const oldest = oldestChangeNote(notes, Date.now());
  return oldest === undefined ? { notes } : { notes, oldest: { ...oldest, packages: [...oldest.packages] } };
}
