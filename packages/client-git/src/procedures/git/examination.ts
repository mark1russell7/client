/** The git commands that examine a repository before the command of a call: `root.ts` and `limits.ts`. */

import { runCommand } from "@procedures/shell/command";
import { stops } from "./context.js";

type CommandResult = Awaited<ReturnType<typeof runCommand>>;

/** The abort signal or the time limit of the command stopped its examination. The command does not start. */
export class StoppedExamination extends Error {
  readonly aborted: boolean;
  readonly timedOut: boolean;

  constructor(result: CommandResult) {
    super("The examination of the repository was stopped");
    this.name = "StoppedExamination";
    this.aborted = result.aborted === true;
    this.timedOut = result.timedOut === true;
  }
}

/** This function runs one git command of an examination, with the abort signal and the time limit of the command that waits for it. */
export async function examineGit(options: { args: string[]; cwd: string; env: Record<string, string | undefined>; input?: string | undefined }): Promise<CommandResult> {
  const { signal, timeout } = stops.getStore() ?? {};
  const result = await runCommand("git", { ...options, signal, timeout });
  if (result.aborted === true || result.timedOut === true) throw new StoppedExamination(result);
  return result;
}

/** This function removes a stopped examination from the examinations of a call: it has no answer, so the next command starts a new one. */
export function forgetWhenStopped(examined: Map<string, Promise<void>>, key: string): void {
  examined.get(key)?.catch((error: unknown) => {
    if (error instanceof StoppedExamination) examined.delete(key);
  });
}
