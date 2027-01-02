/**
 * How the git procedures run git: through `runCommand` of client-shell (roadmap 2.2).
 *
 * Before, they called `execFileSync`: each git call blocked the event loop of the host (an MCP
 * server or a warm `mark` server stopped all its other calls), and the signal of the call could
 * not stop git. Now each call is async, the signal kills git, and the output has a limit.
 */

import { runCommand } from "@procedures/shell/command";
import { isFolder } from "../../disk.js";
import { GIT_MAX_BUFFER } from "./args.js";
import { currentGitLimits, currentGitRoot, stops } from "./context.js";
import { StoppedExamination } from "./examination.js";

/** The part of the procedure context that the git procedures read. */
export interface GitContext {
  signal?: AbortSignal | undefined;
}

export interface GitRunOptions extends GitContext {
  cwd?: string | undefined;
  /** Text to write to the stdin of git (for example a patch for `git apply`). */
  input?: string | undefined;
  /** The encoding of the output (default: utf8). With `latin1`, one character is one byte, so the output keeps its bytes. */
  encoding?: BufferEncoding | undefined;
  /** The time limit in milliseconds. At the limit, the whole process tree of git stops. The default is no limit. */
  timeout?: number | undefined;
  /** Environment variables to add for git (for example `GIT_EDITOR`). */
  env?: Record<string, string> | undefined;
  /** This function tells if an exit code that is not 0 is an answer of git, and no fault. Then the span of git has no error. */
  isAnswer?: ((result: { readonly exitCode: number; readonly stderr: string }) => boolean) | undefined;
}

/** A git command that ended with an exit code other than 0. */
export class GitError extends Error {
  readonly args: readonly string[];
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;

  constructor(
    args: readonly string[],
    exitCode: number,
    stdout: string,
    stderr: string,
  ) {
    super(`git ${args.join(" ")} failed (exit ${exitCode}): ${(stderr || stdout).trim()}`);
    this.args = args;
    this.exitCode = exitCode;
    this.stdout = stdout;
    this.stderr = stderr;
    this.name = "GitError";
  }
}

/** The end of one git call, as `gitTry` gives it: the exit code and the two outputs, with no throw. */
export interface GitTryResult {
  /** The exit code of git. It is 1 when git ended on a signal or did not start. */
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
  /** True when the exit code is 0 and no other fault happened. */
  readonly success: boolean;
  /** True when the signal of the call stopped git. */
  readonly aborted: boolean;
  /** True when git passed the time limit of the call. */
  readonly timedOut: boolean;
  /** True when `stdout` passed the limit `GIT_MAX_BUFFER`: its text is not whole. */
  readonly truncated: boolean;
  /** The error that kept git from starting, for example `spawn git ENOENT`. */
  readonly error?: string | undefined;
  /** The signal that ended git, for example `SIGKILL`. Then the exit code 1 is no answer of git. */
  readonly signal?: string | undefined;
}

/** What kept a git from an exit code of its own and a whole output. */
export type GitStopped = "aborted" | "timeout" | "no start" | "too long" | "signal";

/** This function tells what stopped a git, or `undefined` for a git that ended by itself with its whole output. Each reader of an end uses it. */
export function gitStopped(result: GitTryResult): GitStopped | undefined {
  if (result.aborted) return "aborted";
  if (result.timedOut) return "timeout";
  if (result.error !== undefined) return "no start";
  if (result.truncated) return "too long";
  return result.signal === undefined ? undefined : "signal";
}

/**
 * This function gives the exit code of a git that ended by itself with its whole output, or `undefined`. A caller that reads
 * an exit code as an answer uses it, because a git that something stopped has the exit code 1 too.
 */
export function gitAnswerCode(result: GitTryResult): number | undefined {
  return gitStopped(result) === undefined ? result.exitCode : undefined;
}

/** This function makes the error of a git that failed: an `AbortError`, a `GitError` for an exit code, or an error that names the end. */
export function gitFailure(args: readonly string[], result: GitTryResult, timeout?: number): Error {
  const stopped = gitStopped(result);
  if (stopped === "aborted") {
    const error = new Error(`git ${args[0]} was aborted`);
    error.name = "AbortError";
    return error;
  }
  if (stopped === "timeout") return new Error(`git ${args[0]} passed its time limit of ${timeout} ms`);
  if (result.error !== undefined) return new Error(`git did not start: ${result.error}`);
  if (stopped === "too long") return new Error(`The output of git ${args[0]} is longer than ${GIT_MAX_BUFFER} bytes`);
  if (result.signal !== undefined) return new Error(`The signal ${result.signal} ended git ${args[0]}: ${result.stderr.trim()}`);
  return new GitError(args, result.exitCode, result.stdout, result.stderr);
}

/** The arguments, the folder and the environment of one git command. */
interface GitCommandLine {
  args: string[];
  cwd: string | undefined;
  env: Record<string, string | undefined> | undefined;
}

/** This function applies the rules of a root and of a capability to a git command. It loads the rules only for a call that has them. */
async function underRules(args: string[], options: GitRunOptions): Promise<GitCommandLine> {
  const root = currentGitRoot();
  const limits = currentGitLimits();
  const confined = root === undefined ? { args, cwd: options.cwd, env: options.env } : await (await import("./root.js")).confinedGitCommand(root, args, options.cwd, options.env);
  return limits === undefined ? confined : (await import("./limits.js")).limitedGitCommand(limits, confined, root !== undefined);
}

/** This function gives the text of a start error. The error of a folder that is gone names only the program, so the text names the folder. */
function startErrorText(error: string, cwd: string | undefined): string {
  return cwd === undefined || isFolder(cwd) ? error : `the working folder ${cwd} does not exist, or it is no folder (${error})`;
}

/**
 * This function runs `git <args>` and gives its exit code and its output. It does not throw for the end of git: a non-zero
 * exit code, a signal that aborts, an output past the limit and a start error are fields of the result. The caller reads
 * `success` and `exitCode`. For example, `git merge-base --is-ancestor a b` gives 1 for "no", and that is no fault.
 *
 * The rules of a root and of a capability apply as for `git()`: a refused command still throws, because it is a rule and no
 * result of git. A command of a call runs in a span of `runCommand` (name `git <subcommand>`, attribute `process.exit.code`).
 *
 * @example
 * ```ts
 * const merged = await gitTry(["merge-base", "--is-ancestor", "a", "b"], { cwd });
 * if (merged.exitCode > 1) throw new Error(merged.stderr);
 * ```
 */
export async function gitTry(args: string[], options: GitRunOptions = {}): Promise<GitTryResult> {
  let command: GitCommandLine;
  try {
    command = await stops.run({ signal: options.signal, timeout: options.timeout }, () => underRules(args, options));
  } catch (error) {
    if (!(error instanceof StoppedExamination)) throw error;
    return { exitCode: 1, stdout: "", stderr: "", success: false, aborted: error.aborted, timedOut: error.timedOut, truncated: false };
  }
  const result = await runCommand("git", {
    args: command.args,
    cwd: command.cwd,
    signal: options.signal,
    input: options.input,
    encoding: options.encoding,
    env: command.env,
    timeout: options.timeout,
    maxOutputBytes: GIT_MAX_BUFFER,
    isAnswer: options.isAnswer,
  });
  return {
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
    success: result.success && result.aborted !== true && result.timedOut !== true && result.error === undefined && result.truncated?.stdout !== true,
    aborted: result.aborted === true,
    timedOut: result.timedOut === true,
    truncated: result.truncated?.stdout === true,
    ...(result.error === undefined ? {} : { error: startErrorText(result.error, command.cwd) }),
    ...(result.signal === undefined ? {} : { signal: result.signal }),
  };
}

/**
 * This function runs `git <args>` and gives its stdout. It throws a `GitError` when git fails,
 * and an `AbortError` when the signal aborts. In the handler of a git procedure under a root
 * (`underGitRoot()`), git stays in the root: `confinedGitCommand()` of `root.ts`. Under a capability
 * without `process` (`underGitLimits()`), git starts no program of the repository: `limits.ts`.
 */
export async function git(args: string[], options: GitRunOptions = {}): Promise<string> {
  const result = await gitTry(args, options);
  if (!result.success) throw gitFailure(args, result, options.timeout);
  return result.stdout;
}

/** This function splits output that git wrote with `-z` into its fields. */
export function zFields(output: string): string[] {
  const fields = output.split("\0");
  if (fields.at(-1) === "") fields.pop();
  return fields;
}
