/**
 * runCommand: run a program to its end and give its output (roadmap 2.2).
 *
 * This is the one way the wrapper packages run a program. Each wrapper had its own way: shell
 * strings (`docker`, `pnpm`), synchronous calls that blocked the event loop and ignored the
 * signal (`git`, `cue`), and `spawn` calls that killed only the direct child.
 */

import { finished, type Readable, type Writable } from "node:stream";
import { byteLimitFault } from "./byte-limit.js";
import { DEFAULT_MAX_OUTPUT_BYTES, OutputCollector } from "./output.js";
import { noEnd, type CommandOutcome } from "./outcome.js";
import { startChild, startError, startErrorCode, type SpawnOptions } from "./spawn.js";
import { startTimeLimit, timeLimitFault } from "./time-limit.js";
import { startCommandSpan, type CommandSpan } from "./trace.js";
import { endCommand, stopSignal } from "./tree-kill.js";

export interface CommandOptions extends SpawnOptions {
  /**
   * The stdin of the program: text, bytes, or a stream that the helper pipes to stdin. The end of the stream ends stdin.
   * The helper does not end or destroy the stream. Without it, stdin is empty (the program reads its end at once).
   */
  input?: string | Buffer | Readable | undefined;
  /**
   * After this many milliseconds, the helper ends the process tree (`endCommand`), and the command ends. A program that
   * ignores SIGTERM, or a descendant that keeps the output pipes, does not hold the command. 0 is no limit.
   */
  timeout?: number | undefined;
  /**
   * The time from SIGTERM to SIGKILL at a stop, in milliseconds (default: `END_GRACE_MS`, 5 seconds). A program that
   * ignores SIGTERM thus ends at most this long after its time limit or its abort.
   */
  killGraceMs?: number | undefined;
  /** When the signal aborts, the helper ends the process tree, and the command ends. An aborted signal starts nothing. */
  signal?: AbortSignal | undefined;
  /**
   * The most bytes kept of each output stream (default: 64 MiB). The option `maxStdoutBytes` can give stdout another
   * limit.
   */
  maxOutputBytes?: number | undefined;
  /**
   * The most bytes of stdout, kept or given to `stdoutTo`. The default is `maxOutputBytes`. A large output can go to a
   * file through `stdoutTo`, while stderr keeps a small limit in memory.
   */
  maxStdoutBytes?: number | undefined;
  /** Past the limit, keep the first bytes ("head", the default) or the last bytes ("tail"). */
  keep?: "head" | "tail" | undefined;
  /**
   * The action when an output stream passes its limit (`maxStdoutBytes` or `maxOutputBytes`). With "keep" (the default),
   * the program runs on, and the helper drops the bytes past the limit. With "stop", the helper kills the process tree at
   * once.
   */
  onLimit?: "keep" | "stop" | undefined;
  /**
   * This stream gets the bytes of stdout, and the result gets none. While the stream is full, the helper does not read
   * the pipe, so the program waits in its next write. The helper ends the stream. The result comes after the stream
   * finishes. This option does not go with `keep: "tail"`.
   */
  stdoutTo?: Writable | undefined;
  /** The encoding of the output (default: utf8). */
  encoding?: BufferEncoding | undefined;
  /**
   * The exit codes that are an answer of the program, and no fault. An example is the code 1 of `git diff --quiet`. Then
   * the span of the command has no error. The rules of `isAnswer` apply. A command can have both options.
   */
  answerExitCodes?: readonly number[] | undefined;
  /**
   * More secrets that the caller knows, for example a password in a stream that goes to stdin. The span of a failed command has the
   * first line of its error output, and this helper removes the secrets from it (`failure-words.ts`).
   */
  secrets?: readonly string[] | undefined;
  /**
   * This function tells if an exit code that is not 0 is an answer of the program, and no fault. An example is
   * `git remote get-url origin` in a folder that is no checkout. Then the span of the command has no error. The result does
   * not change: `success` stays false. A time limit, an abort, a signal or a start error is always a fault. When the
   * function throws, the end is a fault.
   */
  isAnswer?: ((result: Pick<CommandResult, "exitCode" | "stdout" | "stderr">) => boolean) | undefined;
}

/**
 * This function tells if the end of a program that ended by itself with an exit code that is not 0 is an answer. It reads
 * the option `answerExitCodes` first, and then it asks the option `isAnswer`.
 */
function answered({ answerExitCodes, isAnswer }: Pick<CommandOptions, "answerExitCodes" | "isAnswer">, result: CommandResult): boolean {
  if (result.exitCode === 0 || result.signal !== undefined) return false;
  if (answerExitCodes?.includes(result.exitCode) === true) return true;
  if (isAnswer === undefined) return false;
  try {
    return isAnswer(result);
  } catch {
    return false;
  }
}

/** The result of a command: its output, and how it ended (`CommandOutcome`). */
export interface CommandResult extends CommandOutcome {
  /** The exit code. It is 1 when the process ended on a signal or did not start. */
  exitCode: number;
  stdout: string;
  stderr: string;
  /** True when the program ended by itself with the exit code 0. It is false for a program that a stop ended, also with the exit code 0. */
  success: boolean;
  /** The time from the start to the end, in milliseconds. */
  duration: number;
  /** The error of the stream of `stdoutTo`. At this error, the helper ends the process tree. */
  outputError?: string;
}

/** The error text of an encoding that `Buffer` does not know. */
export function unknownEncoding(encoding: unknown): string {
  return `Unknown encoding: ${JSON.stringify(encoding)}`;
}

/** The error text of the options `stdoutTo` and `keep: "tail"` together. */
const TAIL_TO_STREAM = 'The option keep: "tail" does not go with stdoutTo. A stream cannot take back the bytes that it got.';

/** This function ends `stream` and waits until it finishes. It gives the text of its error, or `undefined`. It does not throw. */
function endStream(stream: Writable): Promise<string | undefined> {
  return new Promise((resolve) => {
    if (stream.writableFinished) {
      resolve(undefined);
      return;
    }
    finished(stream, (error) => resolve(error ? startError(error) : undefined));
    if (!stream.writableEnded && !stream.destroyed) stream.end();
  });
}

/**
 * This function gives the spawn options with the variables `TRACEPARENT` and `TRACESTATE` of the span
 * of a command. A variable of the option `env` wins over them.
 */
export function withTraceEnv<T extends SpawnOptions>(options: T, span: CommandSpan): T {
  return Object.keys(span.env).length === 0 ? options : { ...options, env: { ...span.env, ...options.env } };
}

/**
 * This function runs `command` with `options.args`. It does not throw: a failure is in the result.
 * With an SDK of OpenTelemetry, the command is a span (`startCommandSpan`) with its subcommand and no other argument.
 */
export function runCommand(command: string, options: CommandOptions = {}): Promise<CommandResult> {
  const started = Date.now();
  const sink = options.stdoutTo;
  // A command that does not start also ends the stream of the caller.
  const early = (result: CommandResult): Promise<CommandResult> => (sink === undefined ? Promise.resolve(result) : endStream(sink).then(() => result));
  if (options.signal?.aborted) {
    return early({ exitCode: 1, stdout: "", stderr: "", success: false, duration: 0, aborted: true });
  }
  const encoding = options.encoding ?? "utf8";
  // An unknown encoding starts nothing. (Before, the decode threw in the "close" listener: the
  // exception ended the host, and the promise never settled: audit O56.)
  if (!Buffer.isEncoding(encoding)) {
    const error = unknownEncoding(encoding);
    return early({ exitCode: 1, stdout: "", stderr: error, success: false, duration: 0, error });
  }
  if (sink !== undefined && options.keep === "tail") {
    return early({ exitCode: 1, stdout: "", stderr: TAIL_TO_STREAM, success: false, duration: 0, error: TAIL_TO_STREAM });
  }
  const fault = timeLimitFault("timeout", options.timeout) ?? timeLimitFault("killGraceMs", options.killGraceMs);
  if (fault !== undefined) {
    return early({ exitCode: 1, stdout: "", stderr: fault, success: false, duration: 0, error: fault });
  }
  const limit = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  const stdoutLimit = options.maxStdoutBytes ?? limit;
  const limitFault = byteLimitFault("maxOutputBytes", limit) ?? byteLimitFault("maxStdoutBytes", stdoutLimit);
  if (limitFault !== undefined) {
    return early({ exitCode: 1, stdout: "", stderr: limitFault, success: false, duration: 0, error: limitFault });
  }
  const stdout = new OutputCollector(stdoutLimit, options.keep);
  const stderr = new OutputCollector(limit, options.keep);

  return new Promise((resolve) => {
    const span = startCommandSpan(command, options);
    let child: ReturnType<typeof startChild>;
    try {
      child = startChild(command, withTraceEnv(options, span), options.input !== undefined ? "pipe" : "ignore");
    } catch (error) {
      span.end({ code: null, startError: error });
      throw error;
    }
    span.started(child.pid);
    let timedOut = false;
    let aborted = false;
    let settled = false;
    let stoppedAtLimit = false;
    let outputError: string | undefined;
    // The bytes of stdout that went to the stream, and true when bytes past the limit did not go.
    let passed = 0;
    let sinkTruncated = false;
    // A stream input goes to stdin through a pipe, and text or bytes go at once
    const input = options.input;
    const piped = input !== undefined && typeof input !== "string" && !Buffer.isBuffer(input) ? input : undefined;

    const stop = (): void => endCommand(child, { graceMs: options.killGraceMs, noEnd: () => ended(null, null, noEnd(child.pid)) });
    const clearLimit = startTimeLimit(options.timeout, () => {
      timedOut = true;
      stop();
    });
    const onAbort = (): void => {
      aborted = true;
      stop();
    };
    options.signal?.addEventListener("abort", onAbort, { once: true });

    const atLimit = (): void => {
      if (options.onLimit !== "stop" || stoppedAtLimit) return;
      stoppedAtLimit = true;
      stop();
    };

    const finish = (result: CommandResult): void => {
      if (settled) return;
      settled = true;
      clearLimit();
      // The stream of the caller stays open when the program ends first
      if (piped) piped.unpipe(child.stdin!);
      options.signal?.removeEventListener("abort", onAbort);
      if (sink === undefined) {
        resolve(result);
        return;
      }
      void endStream(sink).then((error) => {
        const streamError = outputError ?? error;
        if (streamError !== undefined) {
          result.outputError = streamError;
          result.success = false;
        }
        resolve(result);
      });
    };

    if (sink === undefined) {
      child.stdout!.on("data", (chunk: Buffer) => {
        stdout.add(chunk);
        if (stdout.truncated) atLimit();
      });
    } else {
      sink.on("error", (error) => {
        if (outputError !== undefined) return;
        outputError = startError(error);
        stop();
      });
      child.stdout!.on("data", (chunk: Buffer) => {
        if (outputError !== undefined) return;
        const room = Math.max(0, stdoutLimit - passed);
        const part = chunk.length > room ? chunk.subarray(0, room) : chunk;
        if (part.length < chunk.length) {
          sinkTruncated = true;
          atLimit();
        }
        if (part.length === 0) return;
        passed += part.length;
        // A full stream pauses the pipe, so the program waits in its next write (back-pressure)
        if (!sink.write(part)) {
          child.stdout!.pause();
          sink.once("drain", () => child.stdout!.resume());
        }
      });
    }
    child.stderr!.on("data", (chunk: Buffer) => {
      span.stderr(chunk);
      stderr.add(chunk);
      if (stderr.truncated) atLimit();
    });
    if (input !== undefined) {
      // A program that ends before it reads its input closes the pipe: that is not an error here
      child.stdin!.on("error", () => {});
      if (piped) piped.pipe(child.stdin!);
      else child.stdin!.end(input);
    }

    child.on("error", (error) => {
      // The program did not start: no "close" follows
      if (child.pid === undefined) {
        span.end({ code: null, startError: error });
        finish({
          exitCode: 1,
          stdout: "",
          stderr: startError(error),
          success: false,
          duration: Date.now() - started,
          error: startError(error),
          errorCode: startErrorCode(error),
        });
      }
    });

    /** This function makes the result: at the end of the child, or with `unended` for a child that did not end after SIGKILL. */
    const ended = (code: number | null, signal: NodeJS.Signals | null, unended?: ReturnType<typeof noEnd>): void => {
      // On Windows, taskkill ends the process with an exit code and no signal
      const endSignal = signal ?? stopSignal(child);
      const result: CommandResult = {
        exitCode: code ?? 1,
        stdout: stdout.text(encoding),
        stderr: stderr.text(encoding),
        success: code === 0 && endSignal === undefined && !timedOut && !aborted && !stoppedAtLimit && outputError === undefined,
        duration: Date.now() - started,
      };
      if (endSignal) result.signal = endSignal;
      if (timedOut) {
        result.timedOut = true;
        result.timeLimitMs = options.timeout;
      }
      if (aborted) result.aborted = true;
      if (stoppedAtLimit) result.stoppedAtLimit = true;
      const outTruncated = sink === undefined ? stdout.truncated : sinkTruncated;
      if (outTruncated || stderr.truncated) {
        result.truncated = { stdout: outTruncated, stderr: stderr.truncated };
      }
      Object.assign(result, unended);
      const answer = child.pid !== undefined && answered(options, result);
      span.end({ code, signal: endSignal, timedOut, aborted, stoppedAtLimit, outputFailed: outputError !== undefined, answer, startError: unended && { code: unended.errorCode } });
      finish(result);
    };
    child.on("close", (code, signal) => ended(code, signal));
  });
}
