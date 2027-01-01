/**
 * The start of a program that gives its output and throws an error when the program fails. The two functions copy
 * `execFileSync` and the promise form of `execFile` of Node, but they start the program with `spawnProgramSync` and
 * `spawnProgram` of this module.
 *
 * Reason: on Windows, Node looks for a program name with no folder first in the working folder of the child. Thus a
 * repository that has a `git.exe` file starts that file when a script runs git in the folder of the repository.
 * `spawnProgram` finds a program only in the folders of `PATH`, and it starts no shell.
 *
 * The defaults are the defaults of Node, not of `runCommand`: `windowsHide` is false. On Windows, a hidden child of a
 * process with a console gets its own console. That is one more process (conhost.exe) for each start.
 *
 * `execProgram` stops a program in another way than `execFile`. It ends the whole process tree with `endCommand`, and a
 * stopped program is always an error, also when it exits with 0 after the signal.
 */
import type { ChildProcess, ExecFileSyncOptions, ExecFileSyncOptionsWithBufferEncoding, ExecFileSyncOptionsWithStringEncoding, SpawnOptions as NodeSpawnOptions, SpawnSyncReturns } from "node:child_process";
import { noEnd, stopWords, type CommandOutcome } from "./outcome.js";
import { spawnProgram, spawnProgramSync } from "./spawn.js";
import { startTimeLimit, timeLimitFault } from "./time-limit.js";
import { byteLimitFault } from "./byte-limit.js";
import { startCommandSpan } from "./trace.js";
import { endCommand, OWN_PROCESS_GROUP, stopSignal, track } from "./tree-kill.js";

/** The options of `execProgramSync`: the options of `execFileSync` of Node, with no `shell`. */
export type ExecProgramSyncOptions = Omit<ExecFileSyncOptions, "shell">;

/** The error of a program that failed. It has the fields of the result of the start, as the error of `execFileSync` has. */
export type ProgramError = Error & Partial<SpawnSyncReturns<string | Buffer>>;

/**
 * This function starts a program, waits for its end and gives its standard output, as `execFileSync` of Node does:
 * - It throws when the program does not start, exits with a code that is not 0, ends on a signal or passes its time limit.
 *   The error has the fields `status`, `signal`, `stdout` and `stderr`.
 * - With no `stdio` option, the standard error of the program goes to the standard error of this process.
 * - It finds the program as `spawnProgramSync` does: on Windows only in the folders of `PATH`, with no shell.
 */
export function execProgramSync(command: string, args: readonly string[], options: Omit<ExecFileSyncOptionsWithStringEncoding, "shell">): string;
export function execProgramSync(command: string, args: readonly string[], options?: Omit<ExecFileSyncOptionsWithBufferEncoding, "shell">): Buffer;
export function execProgramSync(command: string, args: readonly string[], options?: ExecProgramSyncOptions): string | Buffer;
export function execProgramSync(command: string, args: readonly string[], options: ExecProgramSyncOptions = {}): string | Buffer {
  const result = spawnProgramSync(command, args, { ...options, windowsHide: options.windowsHide ?? false });
  if (options.stdio === undefined && result.stderr) process.stderr.write(result.stderr);
  const error = programError(result, [command, ...args]);
  if (error) throw error;
  return result.stdout;
}

/**
 * This function gives the error of the result of a start, as `execFileSync` makes it, or undefined when the program
 * exited with 0. The words are the program and its arguments, for the text of the error.
 */
export function programError(result: SpawnSyncReturns<string | Buffer>, words: readonly string[]): ProgramError | undefined {
  if (result.error) return Object.assign(result.error, result);
  if (result.status === 0) return undefined;
  const stderr = result.stderr && result.stderr.length > 0 ? `\n${result.stderr.toString()}` : "";
  return Object.assign(new Error(`Command failed: ${words.join(" ")}${stderr}`), result);
}

/** The options of `execProgram`: the options of `execFile` of Node with no `shell`, and the text for the standard input. */
export interface ExecProgramOptions extends Omit<NodeSpawnOptions, "shell" | "stdio" | "timeout" | "killSignal" | "signal"> {
  /** The text or the bytes for the standard input. The standard input closes after it, or at once when there is none. */
  readonly input?: string | Buffer | undefined;
  /** After this number of milliseconds, the process tree gets `killSignal`, and the call fails (default: 0, no limit). */
  readonly timeout?: number | undefined;
  /** The first signal of a stop: at the time limit, at an abort or at too much output (default: SIGTERM). */
  readonly killSignal?: NodeJS.Signals | number | undefined;
  /** The time from `killSignal` to SIGKILL, in milliseconds (default: `END_GRACE_MS`, 5 seconds). */
  readonly killGraceMs?: number | undefined;
  /** When the signal aborts, the process tree gets `killSignal`, and the call fails. An aborted signal starts nothing. */
  readonly signal?: AbortSignal | undefined;
  /**
   * True when the program gets its own process group (default: true on POSIX, false on Windows). A stop then reaches the
   * programs that it started. With `false`, a stop signals only the program itself, and the program keeps the terminal.
   */
  readonly detached?: boolean | undefined;
  /** The maximum length of each output stream. A negative number and `NaN` start nothing. More output stops the program, and the call fails (default: 1 MiB). */
  readonly maxBuffer?: number | undefined;
  /** The encoding of the output (default: utf8). */
  readonly encoding?: BufferEncoding | undefined;
}

/** The error of `execProgram`, with the fields of the error of `execFile`, and the fields that tell what stopped the program. */
export interface ExecProgramError extends Error, Pick<CommandOutcome, "timedOut" | "timeLimitMs" | "aborted" | "truncated"> {
  /**
   * The exit code, or the code of the error, for example `ENOENT`, `ABORT_ERR` or `ERR_CHILD_PROCESS_STDIO_MAXBUFFER`. It
   * is null for a program that the time limit stopped: its exit code is no answer.
   */
  code?: number | string | null;
  /** The signal that ended the program. For a stopped program that exited by itself, it is the first signal of the stop. */
  signal?: NodeJS.Signals | null;
  /** True when this function stopped the program: at the time limit, at an abort or at too much output. */
  killed?: boolean;
  /** The program and its arguments. */
  cmd?: string;
  stdout: string;
  stderr: string;
}

/** The default maximum of each output stream of `execProgram`: the default of `execFile` of Node. */
export const EXEC_MAX_BUFFER: number = 1024 * 1024;

/**
 * This function starts a program, waits for its end and gives its output, as the promise form of `execFile` of Node does.
 * The promise fails in these conditions:
 * - The program does not start.
 * - The program exits with a code that is not 0, or ends on a signal.
 * - The program passes its time limit, an abort stops it, or it writes more than `maxBuffer`. This is also true when the
 *   program exits with 0 after the signal: its output is not whole.
 * - The time limit is a negative number or `NaN`. Then the program does not start.
 *
 * A stop ends the whole process tree with `endCommand`, so the promise always settles. While the program runs, the end of
 * this process ends it too. With an SDK of OpenTelemetry, the program is a span (`startCommandSpan`).
 *
 * It finds the program as `spawnProgram` does: on Windows only in the folders of `PATH`, with no shell. The environment
 * is `env` when it is given, as for `execFile`.
 */
export function execProgram(command: string, args: readonly string[], options: ExecProgramOptions = {}): Promise<{ stdout: string; stderr: string }> {
  const { input, timeout, killSignal = "SIGTERM", killGraceMs, signal: abort, maxBuffer = EXEC_MAX_BUFFER, encoding = "utf8", ...spawnOptions } = options;
  const cmd = [command, ...args].join(" ");
  const nothing = { killed: false, cmd, stdout: "", stderr: "" };
  const fault = timeLimitFault("timeout", timeout) ?? timeLimitFault("killGraceMs", killGraceMs) ?? byteLimitFault("maxBuffer", maxBuffer);
  if (fault !== undefined) return Promise.reject(Object.assign(new RangeError(fault), { code: "ERR_OUT_OF_RANGE" }, nothing));
  if (abort?.aborted) return Promise.reject(Object.assign(abortError(abort), { aborted: true }, nothing));
  return new Promise((resolve, reject) => {
    const span = startCommandSpan(command, { args, env: spawnOptions.env });
    let child: ChildProcess;
    try {
      child = spawnProgram(command, args, {
        ...spawnOptions,
        detached: spawnOptions.detached ?? OWN_PROCESS_GROUP,
        windowsHide: spawnOptions.windowsHide ?? false,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (error) {
      span.end({ code: null, startError: error });
      reject(Object.assign(error instanceof Error ? error : new Error(String(error)), { cmd, stdout: "", stderr: "" }));
      return;
    }
    span.started(child.pid);
    track(child);
    const output = { stdout: [] as Buffer[], stderr: [] as Buffer[] };
    const length = { stdout: 0, stderr: 0 };
    let failure: Error | undefined;
    let killed = false;
    let settled = false;
    const stopped: Pick<CommandOutcome, "timedOut" | "timeLimitMs" | "aborted" | "truncated"> = {};
    const text = (name: "stdout" | "stderr"): string => Buffer.concat(output[name]).toString(encoding);
    const stop = (): void => {
      killed = true;
      endCommand(child, { signal: killSignal, graceMs: killGraceMs, noEnd: () => settle(null, null, noEnd(child.pid)) });
    };
    const clearLimit = startTimeLimit(timeout, () => {
      Object.assign(stopped, { timedOut: true, timeLimitMs: timeout });
      stop();
    });
    const onAbort = (): void => {
      stopped.aborted = true;
      failure ??= abortError(abort);
      stop();
    };
    abort?.addEventListener("abort", onAbort, { once: true });
    const settle = (code: number | null, signal: NodeJS.Signals | null, unended?: ReturnType<typeof noEnd>): void => {
      if (settled) return;
      settled = true;
      clearLimit();
      abort?.removeEventListener("abort", onAbort);
      const stdout = text("stdout");
      const stderr = text("stderr");
      // On Windows, and for a program that exits by itself after the signal, the end has an exit code and no signal
      const endSignal = signal ?? stopSignal(child) ?? null;
      // The end of this process at a signal stops the program too
      killed ||= stopSignal(child) !== undefined;
      const startFailure = child.pid === undefined ? failure : unended && { code: unended.errorCode };
      span.end({ code, signal: endSignal, ...stopped, stoppedAtLimit: stopped.truncated !== undefined, startError: startFailure });
      if (failure === undefined && !killed && code === 0 && signal === null) {
        resolve({ stdout, stderr });
        return;
      }
      const why = killed ? `${stopWords({ ...stopped, signal: endSignal ?? undefined, error: unended?.error })}\n` : "";
      const error: ExecProgramError = Object.assign(
        failure ?? new Error(`Command failed: ${cmd}\n${why}${stderr}`),
        failure === undefined ? { code: killed ? null : code, signal: endSignal } : {},
        stopped,
        { killed, cmd, stdout, stderr },
      );
      reject(error);
    };
    const take = (name: "stdout" | "stderr") => (part: Buffer): void => {
      if (name === "stderr") span.stderr(part);
      if (stopped.truncated !== undefined) return;
      length[name] += part.length;
      if (length[name] > maxBuffer) {
        failure ??= Object.assign(new RangeError(`${name} maxBuffer length exceeded`), { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" });
        stopped.truncated = { stdout: name === "stdout", stderr: name === "stderr" };
        stop();
        return;
      }
      output[name].push(part);
    };
    child.stdout?.on("data", take("stdout"));
    child.stderr?.on("data", take("stderr"));
    // The program can end before it reads all the input. Then the write fails with EPIPE, and the exit code tells the result.
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
    child.on("error", (error) => {
      // An error after the start is a signal that failed: the end of the program follows, or `noEnd` tells that it does not
      if (child.pid !== undefined) return;
      failure ??= error;
      settle(null, null);
    });
    child.on("close", (code, signal) => settle(code, signal));
  });
}

/** This function makes the error of an abort, as `execFile` makes it: its name is `AbortError`, and its cause is the reason of the signal. */
function abortError(signal: AbortSignal | undefined): Error {
  return Object.assign(new Error("The operation was aborted", { cause: signal?.reason }), { name: "AbortError", code: "ABORT_ERR" });
}
