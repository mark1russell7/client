/**
 * shell.which procedure
 *
 * Find the full path to a command.
 */

import { whichProgram } from "../../command/program.js";
import type { ShellWhichInput, ShellWhichOutput } from "../../types.js";

/**
 * This function finds a command in this process, with the lookup of the start of a program. Before, it started `which` or
 * `where`. A host with no `which` then told that no program is there.
 * The second argument is deprecated, and it has no effect: no process runs, so nothing waits for the signal.
 */
export async function shellWhich(input: ShellWhichInput, _ctx?: { signal?: AbortSignal | undefined }): Promise<ShellWhichOutput> {
  const path = input.command.startsWith("-") ? undefined : whichProgram(input.command);
  return path === undefined ? { path: null, found: false } : { path, found: true };
}
