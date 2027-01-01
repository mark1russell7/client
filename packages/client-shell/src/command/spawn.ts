/**
 * Start a child process the one way the helpers allow: an argument list, no shell, no window.
 */

import {
  spawn,
  spawnSync,
  type ChildProcess,
  type SpawnOptions as NodeSpawnOptions,
  type SpawnSyncOptions,
  type SpawnSyncOptionsWithBufferEncoding,
  type SpawnSyncOptionsWithStringEncoding,
  type SpawnSyncReturns,
} from "node:child_process";
import { nameFolderError, nameStartError, nameStartErrors, startFile } from "./program.js";
import { startCommandSpan, tracedEnv, type CommandSpan } from "./trace.js";
import { OWN_PROCESS_GROUP, track } from "./tree-kill.js";

export interface SpawnOptions {
  /** The arguments. Each one goes to the program as it is: no shell reads it. */
  args?: readonly string[] | undefined;
  /** The working directory (default: the current directory of the host). */
  cwd?: string | undefined;
  /**
   * Environment variables of the child. By default they add to the environment of the host. A value of `undefined`
   * removes the variable of the host.
   */
  env?: Record<string, string | undefined> | undefined;
  /**
   * When this value is `false`, the child gets only the variables of `env`, and no variable of the host. On POSIX, a
   * command with no folder then needs `PATH` in `env`. On Windows, libuv also copies the variables that each program
   * needs from the host when `env` does not have them, for example `PATH`, `SYSTEMROOT` and `USERPROFILE`. The default
   * is `true`.
   */
  inheritEnv?: boolean | undefined;
  /**
   * The operation of the command for its span, for example `install`. It comes from a small set of words, and it is never a
   * secret or a value of a user. Without it, the span has the subcommand of a known program (`subcommand.ts`).
   */
  operation?: string | undefined;
  /**
   * On Windows, pass the arguments without quotes. Only `shell.exec` sets it, for the command
   * line of `cmd.exe`.
   */
  windowsVerbatimArguments?: boolean | undefined;
}

/**
 * This function starts `command` with `shell: false` and `windowsHide`. On POSIX the child gets
 * its own process group, so `killTree` reaches its descendants. The child is recorded until it
 * ends, so the end of the host kills it.
 *
 * On Windows, a command with no folder starts from a folder of `PATH` only (`startFile`), never
 * from the working folder. When no folder of `PATH` has it, the start fails with ENOENT, as for
 * a missing program. The error names the command, as before.
 *
 * The child gets the environment of the host with `env` added, or only `env` when `inheritEnv` is `false`.
 */
export function startChild(command: string, options: SpawnOptions, stdin: "pipe" | "ignore"): ChildProcess {
  const env = options.inheritEnv === false ? { ...options.env } : options.env ? { ...process.env, ...options.env } : process.env;
  const file = startFile(command, env);
  const spawnOptions: NodeSpawnOptions = {
    cwd: options.cwd,
    env,
    shell: false,
    windowsHide: true,
    detached: OWN_PROCESS_GROUP,
    stdio: [stdin, "pipe", "pipe"],
    // The program gets the name of the call as its first argument, as before
    argv0: command,
    ...(options.windowsVerbatimArguments ? { windowsVerbatimArguments: true } : {}),
  };
  const args = [...(options.args ?? [])];
  let child: ChildProcess;
  try {
    child = spawn(file, args, spawnOptions);
  } catch (error) {
    // Node throws a code such as ENOTDIR, and it emits only some codes, for example ENOENT
    nameFolderError(error as NodeJS.ErrnoException, options.cwd);
    throw error;
  }
  nameStartErrors(child, command, file, options.cwd);
  track(child);
  return child;
}

/** The option of a caller that has the span of its command. */
export interface ProgramSpanOption {
  /**
   * The span of the command, from `startCommandSpan`. The caller then ends it. Without this option, the function makes the
   * span, the duration point and the log record of the command.
   */
  readonly span?: CommandSpan | undefined;
}

/** The options of `spawnProgram`: the options of `spawn` of Node, without `shell`, and the span of the caller. */
export interface ProgramSpawnOptions extends Omit<NodeSpawnOptions, "shell">, ProgramSpanOption {}

/** The options of `spawnProgramSync`: the options of `spawnSync` of Node, without `shell`, and the span of the caller. */
export interface ProgramSpawnSyncOptions extends Omit<SpawnSyncOptions, "shell">, ProgramSpanOption {}

/**
 * This function starts a program for a caller that keeps the child: for example a detached
 * process, or a process with files as its standard input and output. Each other package of this
 * repository starts a program through this function, `spawnProgramSync`, `runCommand`,
 * `streamCommand` or `processes`: the import rule `program-start-outside-shell` holds it.
 *
 * - On Windows, a command with no folder starts from a folder of `PATH` only (`startFile`), never
 *   from the working folder. When no folder of `PATH` has it, the start fails with ENOENT.
 * - No shell reads the arguments: the option `shell` is always `false`, because a shell has its
 *   own lookup of a program.
 * - The default of `windowsHide` is `true`. The program gets the name of the call as its first
 *   argument (`argv0`).
 * - The error of a failed start names the command, as for a start by name. When the working folder does not exist, the
 *   error tells that, with the code `ERR_NO_WORKING_FOLDER`.
 * - The program gets the trace variables of its span. A span tells the start, and a duration point and a log record tell
 *   the end (`startCommandSpan`).
 *
 * Unlike `startChild`, the function does not record the child, so the end of the host does not
 * stop it. The caller decides when the child stops.
 */
export function spawnProgram(command: string, args: readonly string[], options: ProgramSpawnOptions = {}): ChildProcess {
  const { span: given, ...rest } = options;
  const span = given ?? startCommandSpan(command, { args, env: rest.env });
  const env = tracedEnv(rest.env, span.env);
  let file = command;
  let child: ChildProcess;
  try {
    file = startFile(command, env ?? process.env);
    child = spawn(file, [...args], { argv0: command, windowsHide: true, ...rest, ...(env === undefined ? {} : { env }), shell: false });
  } catch (error) {
    nameFolderError(error as NodeJS.ErrnoException, rest.cwd);
    if (given === undefined) span.end({ code: null, startError: error });
    throw error;
  }
  nameStartErrors(child, command, file, rest.cwd);
  if (given === undefined) span.kept(child);
  return child;
}

/**
 * This function starts a program and waits for its end, as `spawnSync` of Node does. It finds
 * the program as `spawnProgram` does: on Windows only in the folders of `PATH`, with no shell. The
 * error of a failed start (`result.error`) names the command. The program is one span (`startCommandSpan`), and it gets
 * the trace variables of the span.
 */
export function spawnProgramSync(command: string, args: readonly string[], options: Omit<SpawnSyncOptionsWithStringEncoding, "shell"> & ProgramSpanOption): SpawnSyncReturns<string>;
export function spawnProgramSync(command: string, args: readonly string[], options?: Omit<SpawnSyncOptionsWithBufferEncoding, "shell"> & ProgramSpanOption): SpawnSyncReturns<Buffer>;
export function spawnProgramSync(command: string, args: readonly string[], options?: ProgramSpawnSyncOptions): SpawnSyncReturns<string | Buffer>;
export function spawnProgramSync(command: string, args: readonly string[], options: ProgramSpawnSyncOptions = {}): SpawnSyncReturns<string | Buffer> {
  const { span: given, ...rest } = options;
  const span = given ?? startCommandSpan(command, { args, env: rest.env });
  const env = tracedEnv(rest.env, span.env);
  let file = command;
  let result: SpawnSyncReturns<string | Buffer>;
  try {
    file = startFile(command, env ?? process.env);
    result = spawnSync(file, [...args], { argv0: command, windowsHide: true, ...rest, ...(env === undefined ? {} : { env }), shell: false });
  } catch (error) {
    if (given === undefined) span.end({ code: null, startError: error });
    throw error;
  }
  if (result.error !== undefined) {
    nameStartError(result.error, command, file, "spawnSync");
    nameFolderError(result.error, rest.cwd);
  }
  if (given === undefined) {
    span.started(result.pid > 0 ? result.pid : undefined);
    if (result.stderr) span.stderr(result.stderr);
    const code = startErrorCode(result.error);
    const timedOut = code === "ETIMEDOUT";
    const stoppedAtLimit = code === "ENOBUFS";
    span.end({ code: result.status, signal: result.signal, timedOut, stoppedAtLimit, startError: timedOut || stoppedAtLimit ? undefined : result.error });
  }
  return result;
}

/** The text of a thrown value, for example `spawn x ENOENT` of a program that did not start. */
export function startError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The code of an error that kept a program from starting, for example `ENOENT`, or `undefined`. */
export function startErrorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && code !== "" ? code : undefined;
}
