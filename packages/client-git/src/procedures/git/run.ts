/**
 * How the git procedures run git: through `runCommand` of client-shell (roadmap 2.2).
 *
 * Before, they called `execFileSync`: each git call blocked the event loop of the host (an MCP
 * server or a warm `mark` server stopped all its other calls), and the signal of the call could
 * not stop git. Now each call is async, the signal kills git, and the output has a limit.
 */

import { answerCode, runCommand } from "@procedures/shell/command";
import { GIT_MAX_BUFFER } from "./args.js";
import { currentGitLimits, limitedGitCommand } from "./limits.js";
import { gitCommand, gitEnvironment } from "../../command.js";
import { urlRedactor } from "../../url-credentials.js";
import { confinedGitCommand, currentGitRoot } from "./root.js";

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
  /**
   * True keeps the variables of the process that select a repository, for example `GIT_DIR` and `GIT_INDEX_FILE` of a hook. Without
   * it, a call that gives `cwd` reads the repository of `cwd`. A call under a root never keeps them.
   */
  keepGitEnv?: boolean | undefined;
  /** This function tells if an exit code that is not 0 is an answer of git, and no fault. Then the span of git has no error. */
  isAnswer?: ((result: { readonly exitCode: number; readonly stderr: string }) => boolean) | undefined;
}

/** A git command that ended with an exit code other than 0. Its message and its fields hold no credential of a URL: a mark is in its place. */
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
    const redact = urlRedactor(args);
    const shown = args.map(redact);
    const [out, errors] = [redact(stdout), redact(stderr)];
    super(`git ${shown.join(" ")} failed (exit ${exitCode}): ${(errors || out).trim()}`);
    this.args = shown;
    this.exitCode = exitCode;
    this.stdout = out;
    this.stderr = errors;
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

/**
 * This function gives the exit code of a git that ended by itself with its whole output, or `undefined`. A caller that reads
 * an exit code as an answer uses it, because a git that something stopped has the exit code 1 too.
 */
export function gitAnswerCode(result: GitTryResult): number | undefined {
  const { exitCode, aborted, timedOut, error, signal } = result;
  return result.truncated ? undefined : answerCode({ exitCode, aborted, timedOut, error, signal });
}

/** This function makes the error of a git that failed: an `AbortError`, a `GitError` for an exit code, or an error that names the end. */
export function gitFailure(args: readonly string[], result: GitTryResult, timeout?: number): Error {
  if (result.aborted) {
    const error = new Error(`git ${args[0]} was aborted`);
    error.name = "AbortError";
    return error;
  }
  if (result.timedOut) return new Error(`git ${args[0]} passed its time limit of ${timeout} ms`);
  const redact = urlRedactor(args);
  if (result.error !== undefined) return new Error(`git did not start: ${redact(result.error)}`);
  if (result.truncated) return new Error(`The output of git ${args[0]} is longer than ${GIT_MAX_BUFFER} bytes`);
  if (result.signal !== undefined) return new Error(`The signal ${result.signal} ended git ${args[0]}: ${redact(result.stderr).trim()}`);
  return new GitError(args, result.exitCode, result.stdout, result.stderr);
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
  const root = currentGitRoot();
  const limits = currentGitLimits();
  const env = gitEnvironment(options);
  const confined = root === undefined ? { args, cwd: options.cwd, env } : await confinedGitCommand(root, args, options.cwd, env);
  const command = limits === undefined ? confined : await limitedGitCommand(limits, confined, root !== undefined);
  const { signal, input, encoding, isAnswer, keepGitEnv, timeout } = options;
  const start = gitCommand(command.args, { cwd: command.cwd, env: command.env, keepGitEnv, timeout, maxOutputBytes: GIT_MAX_BUFFER });
  const result = await runCommand("git", { ...start, signal, input, encoding, isAnswer });
  return {
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
    success: result.success && result.aborted !== true && result.timedOut !== true && result.error === undefined && result.truncated?.stdout !== true,
    aborted: result.aborted === true,
    timedOut: result.timedOut === true,
    truncated: result.truncated?.stdout === true,
    ...(result.error === undefined ? {} : { error: result.error }),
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
