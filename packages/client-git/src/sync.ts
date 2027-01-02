/**
 * The synchronous start of git, for a caller that must not give the control away between a read and a write of a file. A
 * procedure does not use it: a blocked thread stops all the other calls of a host.
 */

import { spawnProgramSync, startCommandSpan } from "@procedures/shell/command";
import { gitCommand } from "./command.js";

/** The end of a synchronous git command. The outputs are bytes. */
export interface GitSyncResult {
  /** The exit code of git, or null when git ended on a signal or did not start */
  readonly exitCode: number | null;
  readonly stdout: Buffer;
  /** The standard error, or the text of the start error */
  readonly stderr: string;
}

/**
 * A start of git in a folder: the folder, the arguments after `git -C <folder>` and the text for the standard input. The rule
 * `isAnswer` tells which exit codes are an answer and no fault, for example the count of the conflicts of `git merge-file`.
 */
export type GitSyncRunner = (root: string, args: readonly string[], input?: string, isAnswer?: (exitCode: number) => boolean) => GitSyncResult;

const NO_BYTES = Buffer.alloc(0);

/** The limit of an output. A read of many objects gives more than a diff, so it is higher than the limit of a procedure. */
const SYNC_MAX_BUFFER = 256 * 1024 * 1024;

/**
 * This function starts git in a folder and blocks until it ends. It starts the data of `gitCommand`, so a `GIT_DIR` of a
 * hook does not select a different repository. It knows no root of a procedure, because no procedure uses it. With an
 * SDK of OpenTelemetry, the command is one span, as a command of `runCommand`.
 */
export const runGitSync: GitSyncRunner = (root, args, input, isAnswer) => {
  const command = gitCommand(args, { root });
  const span = startCommandSpan("git", { args: command.args, input });
  const result = spawnProgramSync("git", command.args, {
    ...(input === undefined ? {} : { input }),
    maxBuffer: SYNC_MAX_BUFFER,
    env: { ...process.env, ...command.env },
    span,
  });
  span.started(result.pid);
  span.stderr(result.stderr ?? NO_BYTES);
  span.end({ code: result.status, signal: result.signal, startError: result.error, answer: result.status !== null && isAnswer?.(result.status) === true });
  return { exitCode: result.status, stdout: result.stdout ?? NO_BYTES, stderr: result.error?.message ?? String(result.stderr ?? "") };
};
