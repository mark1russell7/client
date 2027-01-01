/**
 * streamCommand: run a program and give each output line while it runs.
 *
 * The queue between the program and the reader has a limit (deep dive WRP-9). When the queue
 * is full, the helper stops reading the pipes of the program. The pipes fill, and the program
 * waits in its next write. When the reader takes items again, the helper reads again. Before,
 * the queue had no limit: a program with a large output filled the memory of the host. The queue has a limit of items and
 * a limit of characters, because one line can have a million characters.
 */

import type { Readable } from "node:stream";
import { createLineSplitter, DEFAULT_MAX_LINE_LENGTH } from "./lines.js";
import type { CommandOutcome } from "./outcome.js";
import { unknownEncoding, withTraceEnv } from "./run.js";
import { startChild, type SpawnOptions } from "./spawn.js";
import { superviseChild } from "./supervise.js";
import { timeLimitFault } from "./time-limit.js";
import { startCommandSpan } from "./trace.js";
import { byteLimitFault } from "./byte-limit.js";

/** One item of a stream: an output line, or the exit of the program (the last item). */
export type CommandStreamItem =
  | { type: "stdout" | "stderr"; line: string }
  | CommandExitItem;

/** The last item of a stream: the exit code, and how the program ended (`CommandOutcome`). */
export interface CommandExitItem extends CommandOutcome {
  type: "exit";
  /** The exit code. It is 1 when the process ended on a signal or did not start. */
  exitCode: number;
  /** The time from the start to the end, in milliseconds. */
  duration: number;
}

export interface StreamCommandOptions extends SpawnOptions {
  /**
   * The stdin of the program: text, bytes, or a stream that the helper pipes to stdin. The end of
   * the stream ends stdin. The helper does not end or destroy the stream. An error of the stream ends the process tree,
   * and the exit item has the error in `inputError`. Without this option, stdin is empty.
   */
  input?: string | Buffer | Readable | undefined;
  /** After this many milliseconds, the helper ends the process tree (`endCommand`). 0 is no limit. */
  timeout?: number | undefined;
  /** The time from SIGTERM to SIGKILL at a stop, in milliseconds (default: `END_GRACE_MS`, 5 seconds). */
  killGraceMs?: number | undefined;
  /** When the signal aborts, the helper ends the process tree. */
  signal?: AbortSignal | undefined;
  /** The exit codes that are an answer of the program, and no fault. Then the span of the command has no error. The items stay the same. */
  answerExitCodes?: readonly number[] | undefined;
  /** More secrets that the caller knows. The helper removes them from the words of a failure in the span of the command. */
  secrets?: readonly string[] | undefined;
  /** The most items that wait for the reader before the helper stops reading (default: 1000). */
  highWaterMark?: number | undefined;
  /** The most characters of the lines that wait for the reader before the helper stops reading (default: 4 Mi characters). */
  highWaterLength?: number | undefined;
  /** A longer line arrives in parts of this many characters (default: 1 MiB). */
  maxLineLength?: number | undefined;
  /** The encoding of the output (default: utf8). */
  encoding?: BufferEncoding | undefined;
}

const DEFAULT_HIGH_WATER_MARK = 1000;

/** Four lines of the default `maxLineLength`. */
const DEFAULT_HIGH_WATER_LENGTH = 4 * DEFAULT_MAX_LINE_LENGTH;

/**
 * This function runs `command` and yields each line of stdout and stderr, then one exit item.
 * When the reader stops early, or the signal aborts, the process tree is killed. A program that
 * cannot start, an encoding that `Buffer` does not know, or a time limit that is no time makes the generator throw. With an SDK
 * of OpenTelemetry, the command is a span (`startCommandSpan`) with its subcommand and no other argument.
 */
export async function* streamCommand(
  command: string,
  options: StreamCommandOptions = {},
): AsyncGenerator<CommandStreamItem, void, undefined> {
  const started = Date.now();
  // A mark that is NaN is no limit, as before the limit of the characters. A comparison with NaN never lets the program go on
  const mark = options.highWaterMark ?? DEFAULT_HIGH_WATER_MARK;
  const highWaterMark = Number.isNaN(mark) ? Infinity : Math.max(1, mark);
  const highWaterLength = options.highWaterLength ?? DEFAULT_HIGH_WATER_LENGTH;
  const encoding = options.encoding ?? "utf8";
  // An unknown encoding starts nothing: the decoders below are made after the start of the program
  if (!Buffer.isEncoding(encoding)) throw new TypeError(unknownEncoding(encoding));
  const fault = timeLimitFault("timeout", options.timeout) ?? timeLimitFault("killGraceMs", options.killGraceMs) ?? byteLimitFault("maxLineLength", options.maxLineLength, 1) ?? byteLimitFault("highWaterLength", options.highWaterLength, 1);
  if (fault !== undefined) throw new RangeError(fault);

  if (options.signal?.aborted) {
    yield { type: "exit", exitCode: 1, duration: 0, aborted: true };
    return;
  }

  const items: CommandStreamItem[] = [];
  let length = 0;
  let paused = false;
  let left = false;
  let ended = false;
  let failure: { error: unknown } | undefined;
  let wake: (() => void) | undefined;
  const notify = (): void => {
    const resume = wake;
    wake = undefined;
    resume?.();
  };
  const push = (type: "stdout" | "stderr", line: string): void => {
    // A reader that left takes no more lines
    if (left) return;
    items.push({ type, line });
    length += line.length;
    if (!paused && (items.length >= highWaterMark || length >= highWaterLength)) {
      paused = true;
      child.pause();
    }
    notify();
  };
  const take = (): CommandStreamItem | undefined => {
    const item = items.shift();
    if (item !== undefined && item.type !== "exit") length -= item.line.length;
    if (paused && items.length <= highWaterMark / 2 && length <= highWaterLength / 2) {
      paused = false;
      child.resume();
    }
    return item;
  };

  // A splitter for each stream keeps a character whose bytes arrive in two chunks (deep dive WRP-2)
  const lineOptions = { maxLineLength: options.maxLineLength ?? DEFAULT_MAX_LINE_LENGTH, encoding };
  const splitters = { stdout: createLineSplitter(lineOptions), stderr: createLineSplitter(lineOptions) };
  const split = (type: "stdout" | "stderr", chunk: Buffer): void => {
    for (const line of splitters[type].push(chunk)) push(type, line);
  };

  const span = startCommandSpan(command, options);
  const child = superviseChild(() => startChild(command, withTraceEnv(options, span), options.input !== undefined ? "pipe" : "ignore"), options, {
    stdout: (chunk) => split("stdout", chunk),
    stderr(chunk) {
      span.stderr(chunk);
      split("stderr", chunk);
    },
    end({ code, signal, timedOut, timeLimitMs, aborted, inputError, startError, unended }) {
      const answer = code !== null && options.answerExitCodes?.includes(code) === true;
      const inputFailed = inputError !== undefined;
      span.end({ code, signal, timedOut, aborted, inputFailed, answer, startError: startError ?? (unended && { code: unended.errorCode }) });
      ended = true;
      if (startError !== undefined) {
        failure = { error: startError };
        notify();
        return;
      }
      for (const type of ["stdout", "stderr"] as const) {
        for (const line of splitters[type].flush()) push(type, line);
      }
      const exit: CommandExitItem = { type: "exit", exitCode: code ?? 1, duration: Date.now() - started, ...unended };
      if (signal) exit.signal = signal;
      if (timedOut) Object.assign(exit, { timedOut, timeLimitMs });
      if (aborted) exit.aborted = true;
      if (inputFailed) exit.inputError = inputError;
      items.push(exit);
      notify();
    },
  });
  span.started(child.pid);

  try {
    for (;;) {
      const item = take();
      if (item !== undefined) {
        yield item;
        continue;
      }
      if (failure) throw failure.error;
      if (ended) return;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    }
  } finally {
    // The reader stopped early: end the program and its descendants. The pipes read again, so
    // they can close.
    left = true;
    items.length = 0;
    child.release();
    if (!ended) {
      child.resume();
      child.stop();
    }
  }
}
