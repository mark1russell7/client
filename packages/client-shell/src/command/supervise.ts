/**
 * The one supervisor of a child process: its start, its input, its time limit, its abort and its end.
 *
 * `runCommand`, `streamCommand` and `execProgram` are readers of it. Before, each one had its own copy of these steps, and a
 * repair of one copy did not reach the others. These are the rules:
 * - The listener of `error` comes first. A start with no free file descriptor gives a child with no pipes, and that is a
 *   failed start.
 * - An error that `spawn` throws, for example for an argument that is too long, is a failed start too.
 * - An error of an input stream ends the process tree, and the end has the error. Without this rule, a program that reads
 *   its input waits for ever.
 * - The reader gets one end. After it, no timer and no listener of this module stays.
 */

import type { ChildProcess } from "node:child_process";
import { finished, type Readable } from "node:stream";
import { noEnd } from "./outcome.js";
import { startError } from "./spawn.js";
import { startTimeLimit } from "./time-limit.js";
import { endCommand, stopSignal } from "./tree-kill.js";

/** The options of `superviseChild`. */
export interface SuperviseOptions {
  /** The standard input of the program: text, bytes or a stream. The stream stays open at the end of the program. */
  readonly input?: string | Buffer | Readable | undefined;
  /** The time limit in milliseconds. The caller checks it with `timeLimitFault`. */
  readonly timeout?: number | undefined;
  /** The first signal of a stop (default: SIGTERM). */
  readonly killSignal?: NodeJS.Signals | number | undefined;
  /** The time from the first signal to SIGKILL. */
  readonly killGraceMs?: number | undefined;
  /** An abort of this signal stops the program. */
  readonly signal?: AbortSignal | undefined;
}

/** The end of a child process. */
export interface ChildEnd {
  /** The exit code, or null for a signal and for a program that did not start or did not end. */
  readonly code: number | null;
  /** The signal that ended the program, or the first signal of a stop. */
  readonly signal?: NodeJS.Signals | undefined;
  readonly timedOut?: true;
  /** The time limit that stopped the program. */
  readonly timeLimitMs?: number | undefined;
  readonly aborted?: true;
  /** The text of the error of the input stream. */
  readonly inputError?: string;
  /** The error that kept the program from starting. */
  readonly startError?: unknown;
  /** True when `endCommand` stopped the program: this module at a stop, or the end of the host. */
  readonly stopped?: boolean;
  /** The fields of a program that did not end after SIGKILL. */
  readonly unended?: ReturnType<typeof noEnd>;
}

/** The functions that read a child process. */
export interface ChildReader {
  stdout(chunk: Buffer): void;
  stderr(chunk: Buffer): void;
  /** This function gets the end, one time. It never runs before `superviseChild` gives its result. */
  end(end: ChildEnd): void;
}

/** A supervised child process. */
export interface SupervisedChild {
  /** The process id. A program that did not start has none. */
  readonly pid: number | undefined;
  /** This method ends the process tree with `endCommand`. */
  stop(): void;
  /** This method stops the read of the output pipes, or of one pipe. The program then waits in its next write. */
  pause(stream?: "stdout" | "stderr"): void;
  /** This method reads the output pipes, or one pipe, again. */
  resume(stream?: "stdout" | "stderr"): void;
  /** This method removes the time limit, the listener of the abort and the pipe of the input. The end still comes. */
  release(): void;
}

/** This function gives a stream to the standard input. It calls `failed` at an error of the stream. The result removes the pipe. */
function feed(source: Readable, stdin: NonNullable<ChildProcess["stdin"]>, failed: (error: Error) => void): () => void {
  const forget = finished(source, { writable: false }, (error) => {
    if (error) failed(error);
    else stdin.end();
  });
  source.pipe(stdin, { end: false });
  return () => {
    forget();
    source.unpipe(stdin);
  };
}

/** This function starts a child with `start` and gives its output and its end to `reader`. It does not throw. */
export function superviseChild(start: () => ChildProcess, options: SuperviseOptions, reader: ChildReader): SupervisedChild {
  const reasons: { timedOut?: true; timeLimitMs?: number | undefined; aborted?: true; inputError?: string } = {};
  let child: ChildProcess | undefined;
  let settled = false;
  let clearLimit = (): void => undefined;
  let unfeed = (): void => undefined;

  const settle = (end: ChildEnd): void => {
    if (settled) return;
    settled = true;
    release();
    reader.end({ ...reasons, stopped: child !== undefined && stopSignal(child) !== undefined, ...end });
  };
  const stop = (): void => {
    const running = child;
    if (running === undefined || settled) return;
    endCommand(running, {
      signal: options.killSignal,
      graceMs: options.killGraceMs,
      noEnd: () => settle({ code: null, signal: stopSignal(running), unended: noEnd(running.pid) }),
    });
  };
  const onAbort = (): void => {
    reasons.aborted = true;
    stop();
  };
  const release = (): void => {
    clearLimit();
    options.signal?.removeEventListener("abort", onAbort);
    unfeed();
    unfeed = () => undefined;
  };
  const supervised = (): SupervisedChild => ({
    pid: child?.pid,
    stop,
    pause(stream) {
      if (stream !== "stderr") child?.stdout?.pause();
      if (stream !== "stdout") child?.stderr?.pause();
    },
    resume(stream) {
      if (stream !== "stderr") child?.stdout?.resume();
      if (stream !== "stdout") child?.stderr?.resume();
    },
    release,
  });

  let started: ChildProcess;
  try {
    started = start();
  } catch (error) {
    queueMicrotask(() => settle({ code: null, startError: error }));
    return supervised();
  }
  child = started;
  started.on("error", (error) => {
    // An error after the start is a signal that failed: the end of the program follows, or `noEnd` tells that it does not
    if (started.pid === undefined) settle({ code: null, startError: error });
  });
  if (started.pid === undefined) return supervised();

  started.on("close", (code, signal) => settle({ code, signal: signal ?? stopSignal(started) }));
  started.stdout?.on("data", (chunk: Buffer) => reader.stdout(chunk));
  started.stderr?.on("data", (chunk: Buffer) => reader.stderr(chunk));
  const { stdin } = started;
  if (stdin) {
    const { input } = options;
    // A program that ends before it reads its input closes the pipe: that is not an error here
    stdin.on("error", () => undefined);
    if (input === undefined || typeof input === "string" || Buffer.isBuffer(input)) {
      stdin.end(input);
    } else {
      unfeed = feed(input, stdin, (error) => {
        reasons.inputError = startError(error);
        stop();
      });
    }
  }
  clearLimit = startTimeLimit(options.timeout, () => {
    reasons.timedOut = true;
    reasons.timeLimitMs = options.timeout;
    stop();
  });
  options.signal?.addEventListener("abort", onAbort, { once: true });
  return supervised();
}
