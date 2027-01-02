/**
 * `@procedures/gh/log-read`: the read of a job log with the GitHub CLI.
 *
 * A log has the color codes of a terminal. `gh` 2.107 refuses to print such an answer with no option `--allow-escape-sequences`, and an
 * older `gh` does not know the option. Thus a reader first asks with no option. When `gh` asks for the option, the reader reads the log
 * again with it. After that, the reader gives each log the option at once.
 *
 * The functions start no program: the caller gives the start of `gh`. The procedures `gh.run.log` and `gh.run.tests` read in this way.
 * This entry point registers no procedures.
 */

import { textOf } from "@mark1russell7/optional/read";

/** The option of `gh api` for an answer with the color codes of a terminal. */
export const GH_ESCAPES = "--allow-escape-sequences";

/** This function tells if `gh` failed because it asks for the option. It reads the message and the error text of the error. */
function asksForOption(error: unknown): boolean {
  return [textOf(error, "message"), textOf(error, "stderr")].some((text) => text?.includes(GH_ESCAPES) === true);
}

/** This function gives a reader of logs for a start of `gh` that blocks, and that throws when `gh` fails. Each other error goes to the caller. */
export function ghLogText(start: (args: readonly string[]) => string): (args: readonly string[]) => string {
  let escapes = false;
  return (args) => {
    if (!escapes) {
      try {
        return start(args);
      } catch (error) {
        if (!asksForOption(error)) throw error;
        escapes = true;
      }
    }
    return start([...args, GH_ESCAPES]);
  };
}

/** This function is `ghLogText` for a start of `gh` that gives a promise. */
export function ghLogReader(start: (args: readonly string[]) => Promise<string>): (args: readonly string[]) => Promise<string> {
  let escapes = false;
  return async (args) => {
    if (!escapes) {
      try {
        return await start(args);
      } catch (error) {
        if (!asksForOption(error)) throw error;
        escapes = true;
      }
    }
    return start([...args, GH_ESCAPES]);
  };
}

/** The answer of a start of `gh` that does not throw. */
export interface GhLogAnswer {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr?: string | undefined;
}

/**
 * This function is `ghLogReader` for a start of `gh` that gives its exit code and does not throw. The reader gives the last answer of `gh`,
 * also a failed one.
 */
export function ghLogAnswers<A extends GhLogAnswer>(start: (args: readonly string[]) => Promise<A>): (args: readonly string[]) => Promise<A> {
  let escapes = false;
  return async (args) => {
    if (!escapes) {
      const answer = await start(args);
      if (answer.code === 0 || answer.stderr?.includes(GH_ESCAPES) !== true) return answer;
      escapes = true;
    }
    return start([...args, GH_ESCAPES]);
  };
}

/**
 * This function reads one log with a start of `gh` that gives its exit code. It has no memory: each call first asks with no option. For two
 * logs or more, use the reader of `ghLogAnswers`.
 */
export async function ghLogAnswer<A extends GhLogAnswer>(start: (args: readonly string[]) => Promise<A>, args: readonly string[]): Promise<A> {
  return ghLogAnswers(start)(args);
}
